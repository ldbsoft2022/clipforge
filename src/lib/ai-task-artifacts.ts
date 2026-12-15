import { randomUUID } from "crypto";
import { mkdir, open, unlink, rename } from "fs/promises";
import { join } from "path";
import { getUploadsDir } from "@/lib/paths";

const MAX_VIDEO_BYTES = 1024 * 1024 * 1024;
const ALLOWED_HOST_SUFFIXES = [".aliyuncs.com", ".alibabacloud.com"];

export function isArchivedVideoUrl(value: string): boolean {
  return value.startsWith("/api/files/generated/");
}

/**
 * Download a provider result URL into ClipForge's persistent uploads directory.
 * HappyWan result URLs expire after 24 hours; archive immediately after success.
 * The file is streamed to disk with a hard size cap and atomically renamed.
 */
export async function archiveGeneratedVideo(remoteUrl: string, provider: string): Promise<string> {
  if (isArchivedVideoUrl(remoteUrl)) return remoteUrl;
  let parsed: URL;
  try { parsed = new URL(remoteUrl); } catch { throw new Error("视频结果 URL 无效"); }
  if (parsed.protocol !== "https:" || !ALLOWED_HOST_SUFFIXES.some((suffix) => parsed.hostname.toLowerCase().endsWith(suffix))) {
    throw new Error("视频结果 URL 不是受信任的 HTTPS 云存储地址");
  }

  const safeProvider = provider.replace(/[^a-z0-9_-]/gi, "").toLowerCase() || "provider";
  const directory = join(getUploadsDir(), "generated", safeProvider);
  await mkdir(directory, { recursive: true });
  const name = randomUUID() + ".mp4";
  const finalPath = join(directory, name);
  const tempPath = finalPath + ".part";
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  try {
    let currentUrl = remoteUrl;
    let response: Response | undefined;
    for (let redirectCount = 0; redirectCount <= 5; redirectCount++) {
      const current = new URL(currentUrl);
      if (current.protocol !== "https:" || !ALLOWED_HOST_SUFFIXES.some((suffix) => current.hostname.toLowerCase().endsWith(suffix))) {
        throw new Error("视频下载重定向到了非受信任的地址");
      }
      response = await fetch(currentUrl, { signal: AbortSignal.timeout(120_000), redirect: "manual" });
      if (response.status < 300 || response.status >= 400) break;
      const location = response.headers.get("location");
      if (!location || redirectCount === 5) throw new Error("视频下载重定向次数过多或缺少 Location");
      currentUrl = new URL(location, currentUrl).toString();
    }
    if (!response || !response.ok || !response.body) throw new Error("下载视频失败：HTTP " + (response?.status ?? "unknown"));
    const length = Number(response.headers.get("content-length") || 0);
    if (length > MAX_VIDEO_BYTES) throw new Error("视频文件超过 1GB 安全限制");
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType && !contentType.includes("video/") && !contentType.includes("octet-stream")) {
      throw new Error("视频下载返回了非视频内容");
    }
    handle = await open(tempPath, "wx");
    const reader = response.body.getReader();
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_VIDEO_BYTES) {
        await reader.cancel();
        throw new Error("视频文件超过 1GB 安全限制");
      }
      await handle.writeFile(Buffer.from(value));
    }
    if (total === 0) throw new Error("视频文件为空");
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(tempPath, finalPath);
    return "/api/files/generated/" + safeProvider + "/" + name;
  } catch (error) {
    if (handle) await handle.close().catch(() => undefined);
    await unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { archiveGeneratedVideo, isArchivedVideoUrl } from "./ai-task-artifacts";

let root: string | undefined;
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  if (root) await rm(root, { recursive: true, force: true });
  root = undefined;
});

describe("archiveGeneratedVideo", () => {
  it("streams a provider MP4 into persistent uploads and returns a local file URL", async () => {
    root = await mkdtemp(join(tmpdir(), "clipforge-archive-"));
    vi.stubEnv("APP_DATA_DIR", root);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(new Uint8Array([0, 0, 0, 1, 102, 116, 121, 112]), {
      status: 200, headers: { "content-type": "video/mp4" },
    })));
    const url = await archiveGeneratedVideo("https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/demo.mp4", "happywan");
    expect(url).toMatch(/^\/api\/files\/generated\/happywan\/[0-9a-f-]+\.mp4$/i);
    expect(isArchivedVideoUrl(url)).toBe(true);
    const file = join(root, "uploads", url.replace("/api/files/", ""));
    expect((await readFile(file)).byteLength).toBe(8);
  });

  it("does not fetch untrusted or non-HTTPS result URLs", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(archiveGeneratedVideo("http://127.0.0.1/private.mp4", "happywan")).rejects.toThrow(/受信任/);
    await expect(archiveGeneratedVideo("https://attacker.example/video.mp4", "happywan")).rejects.toThrow(/受信任/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not re-download an already archived file", async () => {
    const url = "/api/files/generated/happywan/already.mp4";
    expect(await archiveGeneratedVideo(url, "happywan")).toBe(url);
  });
});

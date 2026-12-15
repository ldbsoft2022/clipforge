import { getDb } from "@/lib/db";
import { aiTasks } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { attachReplicaTask, recoverReplica } from "@/lib/replicate-job";
import { NextRequest, NextResponse } from "next/server";
import { createProvider } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/base";
import { apiError, errText } from "@/lib/api-error";
import { updateAiTaskByProviderTaskId, type AiTaskStatus } from "@/lib/ai-tasks";
import type { TaskStatusEnum } from "@/lib/providers/types";
import { archiveGeneratedVideo, isArchivedVideoUrl } from "@/lib/ai-task-artifacts";

// Query / resume a previously submitted video task by its provider task ID (issue #16).
// POST because the request carries the API key — keys must never appear in URLs.
// body: { provider, apiKey, baseUrl?, taskId, wait? }
//   wait=false (default): single status check
//   wait=true: block until the task reaches a terminal state (resume flow)
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return apiError(req, "请求体必须是 JSON 对象", "Request body must be a JSON object", 400);
  }
  const { provider: providerName, apiKey, baseUrl, taskId, wait } = body;

  if (!providerName || !taskId) {
    return apiError(req, "缺少必要参数（provider / taskId）", "Missing required parameters (provider / taskId)");
  }
  if (!apiKey) {
    return apiError(req, "缺少 API Key，请先在设置中配置对应平台", "Missing API Key, please configure the corresponding platform in settings first");
  }

  // map the provider's task status to the persisted ai_tasks status
  const toRowStatus = (s: TaskStatusEnum): AiTaskStatus =>
    s === "completed" ? "completed" : s === "failed" || s === "cancelled" ? "failed" : "processing";

  try {
    const provider = createProvider({ name: providerName, apiKey, baseUrl });

    if (body.attachReplica === true) {
      if (typeof body.projectId !== "string" || typeof taskId !== "string") return apiError(req, "无效项目或任务 ID", "Invalid project or task ID", 400);
      const job = attachReplicaTask(body.projectId, providerName, taskId);
      return NextResponse.json(await recoverReplica(job, provider));
    }
    const replica = getDb().select().from(aiTasks).where(and(eq(aiTasks.purpose, "replicate"), eq(aiTasks.provider, providerName), eq(aiTasks.taskId, taskId))).get();
    if (replica) return NextResponse.json(await recoverReplica(replica, provider));
    // A locally archived result is permanent: do not query the expiring provider URL again.
    const savedTask = getDb().select().from(aiTasks).where(and(eq(aiTasks.provider, providerName), eq(aiTasks.taskId, taskId))).get();
    if (savedTask?.status === "completed" && savedTask.resultUrls?.length && savedTask.resultUrls.every(isArchivedVideoUrl)) {
      return NextResponse.json({ taskId, status: "completed", videoUrls: savedTask.resultUrls, archivePending: false, recoveredFromLocalArchive: true });
    }
    try {
      const status = wait && provider.waitForTask
        ? await provider.waitForTask(taskId, { interval: 5000 })
        : await provider.getTaskStatus(taskId);

      const result = status.result;
      const videoUrls = result && "videoUrls" in result ? result.videoUrls : undefined;
      let durableVideoUrls = videoUrls;
      let archivePending = false;
      if (providerName === "happywan" && status.status === "completed" && videoUrls?.length) {
        try {
          durableVideoUrls = await Promise.all(videoUrls.map((url) => archiveGeneratedVideo(url, providerName)));
        } catch (archiveError) {
          archivePending = true;
          console.error("HappyWan 恢复任务归档失败:", archiveError);
        }
      }
      await updateAiTaskByProviderTaskId(providerName, taskId, {
        status: archivePending ? "unknown" : toRowStatus(status.status),
        ...(durableVideoUrls && { resultUrls: durableVideoUrls }),
        error: archivePending ? "视频已生成，但本地归档失败；请稍后重试" : status.error ?? null,
      });
      return NextResponse.json({
        taskId, status: status.status, videoUrls: durableVideoUrls, archivePending, error: status.error,
      });
    } catch (error) {
      // definitive failure vs. lost contact — a paid task must never be downgraded to
      // "failed" just because we couldn't reach the status endpoint
      const failed = error instanceof ProviderError && error.code === "TASK_FAILED";
      const message = error instanceof Error ? error.message : String(error);
      await updateAiTaskByProviderTaskId(providerName, taskId, {
        status: failed ? "failed" : "unknown",
        error: message,
      });
      return NextResponse.json(
        { error: message, taskId, recoverable: !failed },
        { status: failed ? 500 : 504 }
      );
    }
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : errText(req, "查询任务失败", "Task query failed") },
      { status: 500 }
    );
  }
}

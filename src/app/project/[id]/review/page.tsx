"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useSettingsStore } from "@/lib/stores/settings-store";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProjectHeader } from "@/components/project-header";

type Review = {
  id: string;
  assetId: string;
  shotId: number;
  verdict: "accept" | "review" | "reject";
  humanDecision: "accepted" | "rejected" | null;
  report: { overall: number; summary?: string; dimensions?: Array<{ name: string; score: number; notes?: string }> };
  disposition?: { action?: string; reasons?: string[] };
};
type Candidate = {
  id: string;
  shotId: number;
  filePath: string;
  thumbnailPath?: string | null;
  model?: string | null;
  provider?: string | null;
  selected: boolean;
  latestReview: Review | null;
};

export default function ProjectReviewPage() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const scriptId = search.get("scriptId") || "";
  const llm = useSettingsStore((s) => s.llm);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [reviewCount, setReviewCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/project/${id}/quality${scriptId ? `?scriptId=${encodeURIComponent(scriptId)}` : ""}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "读取审核队列失败");
      setCandidates(data.candidates || []);
      setReviewCount(data.reviewCount || 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "读取审核队列失败");
    } finally {
      setLoading(false);
    }
  }, [id, scriptId]);

  useEffect(() => { void load(); }, [load]);

  const pending = useMemo(() => candidates.filter((item) => !item.latestReview?.humanDecision), [candidates]);
  const evaluate = async (assetId: string) => {
    if (!llm.baseUrl || !llm.apiKey || !llm.model) {
      setError("请先在设置中配置 DeepSeek / OpenAI 兼容模型；视觉审核还需要可用的 visionModel。");
      return;
    }
    setBusy(assetId); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/project/${id}/quality`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assetId, llmConfig: llm }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "AI 质量评估失败");
      setNotice(`分镜 #${data.shotId} 已完成 AI 评估，请人工确认。`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI 质量评估失败");
    } finally { setBusy(null); }
  };

  const decide = async (reviewId: string, decision: "accepted" | "rejected", assetId: string) => {
    setBusy(assetId); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/project/${id}/quality`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId, decision }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "保存人工审核结果失败");
      setNotice(decision === "accepted" ? "已通过并设为该分镜的当前有效素材。" : "已标记为拒绝；原素材和历史版本均保留。");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "保存人工审核结果失败");
    } finally { setBusy(null); }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 space-y-5">
      <ProjectHeader projectId={id} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">生产质检 / Human-in-the-loop</p>
          <h1 className="text-2xl font-semibold">真人剧情视频人工审核台</h1>
          <p className="mt-1 text-sm text-muted-foreground">先检查人物、商品、剧情和画面连续性，再决定是否进入剪辑与发布。</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => void load()} disabled={loading}>刷新队列</Button>
          <Link href={`/project/${id}/assets`}><Button variant="outline">返回素材页</Button></Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">待人工处理</p><p className="text-2xl font-semibold">{pending.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">已生成评估记录</p><p className="text-2xl font-semibold">{reviewCount}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">可评估素材</p><p className="text-2xl font-semibold">{candidates.length}</p></CardContent></Card>
      </div>

      {error && <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/5 p-3 text-sm text-red-500">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm">{notice}</div>}
      {!llm.visionModel && <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">尚未配置视觉模型。请在设置中填写 Vision 模型；纯文本模型不能完成画面评估。AI 评估是辅助，最终仍由人工决定。</div>}

      {loading ? <p className="py-12 text-center text-muted-foreground">正在加载审核素材…</p> :
        candidates.length === 0 ? <Card><CardContent className="p-8 text-center text-muted-foreground">当前脚本没有已完成的 AI 视频素材。请先到素材页生成素材，再返回审核。</CardContent></Card> :
        <div className="space-y-4">
          {candidates.map((item) => {
            const review = item.latestReview;
            const video = /\.(mp4|webm|mov|m4v)(\?|$)/i.test(item.filePath);
            return <Card key={item.id}><CardContent className="grid gap-4 p-4 md:grid-cols-[minmax(220px,34%)_1fr]">
              <div className="overflow-hidden rounded-lg bg-black">
                {video ? <video src={item.filePath} controls preload="metadata" className="max-h-[420px] w-full" /> : <img src={item.filePath} alt={`分镜 ${item.shotId} 素材`} className="max-h-[420px] w-full object-contain" />}
              </div>
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">分镜 #{item.shotId + 1}</h2>
                  <Badge variant={item.selected ? "default" : "secondary"}>{item.selected ? "当前采用" : "候选版本"}</Badge>
                  {review && <Badge variant={review.humanDecision === "accepted" ? "default" : review.humanDecision === "rejected" ? "destructive" : "secondary"}>{review.humanDecision === "accepted" ? "人工通过" : review.humanDecision === "rejected" ? "人工拒绝" : `AI 建议：${review.verdict}`}</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">{[item.provider, item.model].filter(Boolean).join(" · ") || "AI 生成素材"} · {item.id}</p>
                {review ? <div className="space-y-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between"><span className="text-sm font-medium">AI 质量评分</span><span className="text-lg font-semibold tabular-nums">{review.report?.overall ?? "—"}/100</span></div>
                  <p className="text-sm">{review.report?.summary || review.disposition?.reasons?.join("；") || "已完成质量评估。"}</p>
                  {review.report?.dimensions?.length ? <ul className="grid gap-1 sm:grid-cols-2">{review.report.dimensions.map((d, i) => <li key={i} className="text-xs text-muted-foreground">{d.name}: {d.score}/100 {d.notes ? `— ${d.notes}` : ""}</li>)}</ul> : null}
                </div> : <p className="text-sm text-muted-foreground">尚未评估。先运行 AI 画面质检，再进行人工确认。</p>}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => void evaluate(item.id)} disabled={busy !== null}>{busy === item.id ? "处理中…" : review ? "重新评估" : "AI 画面质检"}</Button>
                  {review && !review.humanDecision && <><Button variant="default" onClick={() => void decide(review.id, "accepted", item.id)} disabled={busy !== null}>人工通过并采用</Button><Button variant="destructive" onClick={() => void decide(review.id, "rejected", item.id)} disabled={busy !== null}>人工拒绝</Button></>}
                </div>
                <p className="text-xs text-muted-foreground">审核重点：人物跨镜头一致性、商品外观与包装、剧情逻辑、口播与画面匹配、字幕与广告合规。拒绝不会删除素材，也不会自动触发付费重生成。</p>
              </div>
            </CardContent></Card>;
          })}
        </div>}
    </main>
  );
}

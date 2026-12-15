"use client";

import { useEffect, useMemo, useState } from "react";

type MetricRow = {
  id: string; projectId: string; platform?: string | null; views: number; clicks: number;
  likes: number; comments: number; shares: number; orders: number; refunds: number;
  grossRevenue: number; refundAmount: number; commissionAmount: number; currency: string;
  publishedAt?: number | string | null; publishedUrl?: string | null; note?: string | null;
  project?: { id: string; name: string; productName?: string | null } | null;
};
type Summary = {
  views: number; clicks: number; orders: number; refunds: number;
  grossRevenue: number; refundAmount: number; commissionAmount: number;
};
const empty: Summary = { views: 0, clicks: 0, orders: 0, refunds: 0, grossRevenue: 0, refundAmount: 0, commissionAmount: 0 };
const money = (n: number) => "¥" + (Number(n) || 0).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rate = (a: number, b: number) => b > 0 ? (a / b * 100).toFixed(2) + "%" : "—";

export default function PerformancePage() {
  const [totals, setTotals] = useState<Summary>(empty);
  const [metrics, setMetrics] = useState<MetricRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    fetch("/api/commerce/summary").then(async (r) => {
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || "读取统计失败");
      if (alive) { setTotals(data.totals || empty); setMetrics(Array.isArray(data.metrics) ? data.metrics : []); }
    }).catch((e) => { if (alive) setError(e instanceof Error ? e.message : "读取统计失败"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const ctr = useMemo(() => rate(totals.clicks, totals.views), [totals]);
  const orderRate = useMemo(() => rate(totals.orders, totals.clicks), [totals]);
  const cards = [
    ["累计播放", totals.views.toLocaleString("zh-CN"), "播放量"],
    ["商品点击", totals.clicks.toLocaleString("zh-CN"), "点击率 " + ctr],
    ["成交订单", totals.orders.toLocaleString("zh-CN"), "退款 " + totals.refunds],
    ["成交金额", money(totals.grossRevenue), "退款金额 " + money(totals.refundAmount)],
    ["实际佣金", money(totals.commissionAmount), "点击转化率 " + orderRate],
  ];

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-5 py-8">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">CLIPFORGE COMMERCE</p>
          <h1 className="mt-2 text-2xl font-bold">带货收益分析</h1>
          <p className="mt-2 text-sm text-muted-foreground">以人工录入的平台实际数据为准，追踪视频表现、商品订单和佣金回报。</p>
        </div>
        <a href="/publish" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">登记发布数据</a>
      </div>
      {error && <p className="mb-4 rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map(([title,value,sub]) => <div key={title} className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{title}</p><p className="mt-2 text-xl font-bold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted-foreground">{sub}</p></div>)}
      </section>
      <section className="mt-7 overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3"><h2 className="text-sm font-semibold">发布记录</h2><span className="text-xs text-muted-foreground">{metrics.length} 条</span></div>
        {loading ? <p className="p-6 text-sm text-muted-foreground">正在加载…</p> : metrics.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">还没有发布数据。完成视频号发布后，登记播放、点击、订单和佣金数据。</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="bg-muted/40 text-muted-foreground"><tr>{["日期","商品 / 项目","平台","视频","播放","点击","订单","退款","成交金额","实际佣金"].map((x) => <th key={x} className="px-3 py-3 font-medium">{x}</th>)}</tr></thead>
              <tbody>{metrics.map((m) => <tr key={m.id} className="border-t border-border/70">
                <td className="whitespace-nowrap px-3 py-3">{m.publishedAt ? new Date(m.publishedAt).toLocaleDateString("zh-CN") : "—"}</td>
                <td className="max-w-[220px] truncate px-3 py-3">{m.project?.productName || m.project?.name || m.projectId}</td>
                <td className="px-3 py-3">{m.platform === "wechat_channels" ? "视频号" : m.platform || "—"}</td>
                <td className="px-3 py-3">{m.publishedUrl ? <a href={m.publishedUrl} target="_blank" rel="noreferrer" className="text-primary underline">打开</a> : "—"}</td>
                <td className="px-3 py-3 tabular-nums">{m.views.toLocaleString("zh-CN")}</td>
                <td className="px-3 py-3 tabular-nums">{m.clicks.toLocaleString("zh-CN")}</td>
                <td className="px-3 py-3 tabular-nums">{m.orders.toLocaleString("zh-CN")}</td>
                <td className="px-3 py-3 tabular-nums">{m.refunds.toLocaleString("zh-CN")}</td>
                <td className="px-3 py-3 tabular-nums">{money(m.grossRevenue)}</td>
                <td className="px-3 py-3 font-semibold tabular-nums">{money(m.commissionAmount)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
      <p className="mt-4 text-xs text-muted-foreground">当前版本不直接接入视频号订单或佣金 API；平台数据需要人工录入。实际佣金请以平台结算数据为准，不使用佣金比例估算真实收益。</p>
    </main>
  );
}

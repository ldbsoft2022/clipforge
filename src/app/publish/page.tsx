"use client";

import { useEffect, useMemo, useState } from "react";

type ProjectRow = {
  id: string;
  name: string;
  productName?: string | null;
  productCategory?: string | null;
  shopUrl?: string | null;
};

const fieldClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary";
const labelClass = "mb-1.5 block text-xs font-medium text-muted-foreground";

export default function PublishPage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [projectId, setProjectId] = useState("");
  const [platform, setPlatform] = useState("wechat_channels");
  const [publishedUrl, setPublishedUrl] = useState("");
  const [views, setViews] = useState("0");
  const [clicks, setClicks] = useState("0");
  const [likes, setLikes] = useState("0");
  const [comments, setComments] = useState("0");
  const [shares, setShares] = useState("0");
  const [orders, setOrders] = useState("0");
  const [refunds, setRefunds] = useState("0");
  const [grossRevenue, setGrossRevenue] = useState("0");
  const [refundAmount, setRefundAmount] = useState("0");
  const [commissionAmount, setCommissionAmount] = useState("0");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetch("/api/project").then((r) => r.json()).then((rows) => {
      if (!alive) return;
      const list = Array.isArray(rows) ? rows as ProjectRow[] : [];
      setProjects(list);
      if (list.length) setProjectId(list[0].id);
    }).catch(() => { if (alive) setMessage("项目列表加载失败，请刷新重试"); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const selected = useMemo(() => projects.find((p) => p.id === projectId), [projects, projectId]);

  async function submit() {
    if (!projectId || saving) return;
    setSaving(true);
    setMessage("");
    const count = (v: string) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) throw new Error("播放、点击、互动、订单和退款数量必须填写非负整数。");
      return n;
    };
    const amount = (v: string) => {
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > 1_000_000_000) throw new Error("金额必须填写 0 到 10 亿元之间的有效数字。");
      return Math.round(n * 100) / 100;
    };
    try {
      const response = await fetch("/api/project/" + encodeURIComponent(projectId) + "/metrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform, views: count(views), clicks: count(clicks), likes: count(likes),
          comments: count(comments), shares: count(shares), orders: count(orders),
          refunds: count(refunds), grossRevenue: amount(grossRevenue),
          refundAmount: amount(refundAmount), commissionAmount: amount(commissionAmount),
          currency: "CNY", publishedUrl: publishedUrl.trim() || undefined, note: note.trim() || undefined,
          publishedAt: Date.now(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "保存发布记录失败");
      setMessage("发布数据已保存。可在「收益分析」查看汇总。");
      setPublishedUrl("");
      setNote("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-5 py-8">
      <div className="mb-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">CLIPFORGE COMMERCE</p>
        <h1 className="mt-2 text-2xl font-bold">视频号发布登记</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">成片由人工审核并发布。发布后在这里登记视频链接、播放表现、商品订单和平台实际结算佣金。</p>
      </div>
      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={labelClass}>关联项目 / 商品</label>
            <select className={fieldClass} value={projectId} onChange={(e) => setProjectId(e.target.value)} disabled={loading || !projects.length}>
              {projects.length === 0 && <option value="">{loading ? "加载中…" : "暂无项目，请先完成视频生产"}</option>}
              {projects.map((p) => <option key={p.id} value={p.id}>{p.productName || p.name} · {p.name}</option>)}
            </select>
            {selected?.shopUrl && <a className="mt-2 inline-block text-xs text-primary underline" href={selected.shopUrl} target="_blank" rel="noreferrer">打开商品推广链接</a>}
          </div>
          <div>
            <label className={labelClass}>发布平台</label>
            <select className={fieldClass} value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="wechat_channels">微信视频号</option>
              <option value="douyin">抖音</option>
              <option value="xiaohongshu">小红书</option>
              <option value="kuaishou">快手</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>视频发布链接（选填）</label>
            <input className={fieldClass} type="url" value={publishedUrl} onChange={(e) => setPublishedUrl(e.target.value)} placeholder="粘贴已发布的视频链接" />
          </div>
          <div className="sm:col-span-2"><h2 className="border-b border-border pb-2 text-sm font-semibold">播放与互动</h2></div>
          {([["播放量",views,setViews],["商品点击",clicks,setClicks],["点赞",likes,setLikes],["评论",comments,setComments],["分享",shares,setShares]] as const).map(([name,value,setter]) => (
            <div key={name}><label className={labelClass}>{name}</label><input className={fieldClass} type="number" min="0" value={value} onChange={(e) => setter(e.target.value)} /></div>
          ))}
          <div className="sm:col-span-2"><h2 className="border-b border-border pb-2 text-sm font-semibold">订单与收益（以平台实际数据为准）</h2></div>
          {([["下单数",orders,setOrders],["退款订单",refunds,setRefunds],["成交金额（元）",grossRevenue,setGrossRevenue],["退款金额（元）",refundAmount,setRefundAmount],["实际佣金（元）",commissionAmount,setCommissionAmount]] as const).map(([name,value,setter]) => (
            <div key={name}><label className={labelClass}>{name}</label><input className={fieldClass} type="number" min="0" step="0.01" value={value} onChange={(e) => setter(e.target.value)} /></div>
          ))}
          <div className="sm:col-span-2"><label className={labelClass}>备注</label><textarea className={fieldClass} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="例如：平台后台截图编号、结算周期、订单归因说明" /></div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => void submit()} disabled={!projectId || saving} className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{saving ? "保存中…" : "保存发布记录"}</button>
          {message && <p className="text-sm text-muted-foreground">{message}</p>}
        </div>
      </section>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">注意：视频号订单、点击和佣金暂由人工从平台后台录入；本页面不登录视频号、不自动发布，也不声称能够直接读取平台私有数据。</p>
    </main>
  );
}

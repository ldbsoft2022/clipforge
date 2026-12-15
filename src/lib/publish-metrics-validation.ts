export type PublishMetricsInput = {
  platform: string | null;
  publishedUrl: string | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  orders: number;
  clicks: number;
  refunds: number;
  grossRevenue: number;
  refundAmount: number;
  commissionAmount: number;
  currency: string;
  note: string | null;
  publishedAt: Date | null;
};

type ParseResult = { ok: true; value: PublishMetricsInput } | { ok: false; error: string };

const COUNT_FIELDS = ["views", "likes", "comments", "shares", "orders", "clicks", "refunds"] as const;
const MONEY_FIELDS = ["grossRevenue", "refundAmount", "commissionAmount"] as const;
const MAX_COUNT = 2_000_000_000;
const MAX_MONEY = 1_000_000_000;

function numericField(raw: Record<string, unknown>, key: string, max: number, integer: boolean): number | null {
  const value = raw[key];
  if (value === undefined || value === null) return 0;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > max) return null;
  if (integer && !Number.isInteger(value)) return null;
  return integer ? value : Math.round(value * 100) / 100;
}

export function parsePublishMetricsInput(input: unknown): ParseResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "发布数据必须是 JSON 对象 / Publish metrics must be a JSON object" };
  }
  const raw = input as Record<string, unknown>;
  const counts: Record<string, number> = {};
  for (const key of COUNT_FIELDS) {
    const value = numericField(raw, key, MAX_COUNT, true);
    if (value === null) return { ok: false, error: `${key} 必须是 0 到 ${MAX_COUNT} 之间的整数 / Invalid count: ${key}` };
    counts[key] = value;
  }
  const money: Record<string, number> = {};
  for (const key of MONEY_FIELDS) {
    const value = numericField(raw, key, MAX_MONEY, false);
    if (value === null) return { ok: false, error: `${key} 必须是 0 到 ${MAX_MONEY} 之间的有效金额 / Invalid amount: ${key}` };
    money[key] = value;
  }

  let publishedUrl: string | null = null;
  if (raw.publishedUrl !== undefined && raw.publishedUrl !== null && raw.publishedUrl !== "") {
    if (typeof raw.publishedUrl !== "string" || raw.publishedUrl.length > 2048) {
      return { ok: false, error: "视频链接格式无效或过长 / Invalid published video URL" };
    }
    try {
      const url = new URL(raw.publishedUrl.trim());
      if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error("invalid");
      publishedUrl = url.toString();
    } catch {
      return { ok: false, error: "视频链接必须是有效的 HTTP 或 HTTPS 地址 / URL must be a valid HTTP(S) URL" };
    }
  }

  const allowedPlatforms = new Set(["wechat_channels", "douyin", "xiaohongshu", "kuaishou"]);
  const platform = raw.platform === undefined || raw.platform === null || raw.platform === ""
    ? null
    : typeof raw.platform === "string" && allowedPlatforms.has(raw.platform.trim())
      ? raw.platform.trim()
      : null;
  if (raw.platform !== undefined && raw.platform !== null && raw.platform !== "" && platform === null) {
    return { ok: false, error: "发布平台不受支持 / Unsupported publishing platform" };
  }

  const currency = raw.currency === undefined ? "CNY" : raw.currency;
  if (currency !== "CNY") {
    return { ok: false, error: "当前中国大陆版本仅支持人民币 CNY，避免跨币种错误汇总 / This Mainland China release supports CNY only" };
  }

  let publishedAt: Date | null = null;
  if (raw.publishedAt !== undefined && raw.publishedAt !== null) {
    if (typeof raw.publishedAt !== "number" || !Number.isFinite(raw.publishedAt)) {
      return { ok: false, error: "发布时间无效 / Invalid published timestamp" };
    }
    publishedAt = new Date(raw.publishedAt);
    if (Number.isNaN(publishedAt.getTime())) return { ok: false, error: "发布时间无效 / Invalid published timestamp" };
  }

  if (raw.note !== undefined && raw.note !== null && typeof raw.note !== "string") {
    return { ok: false, error: "备注必须是文本 / Note must be text" };
  }

  return {
    ok: true,
    value: {
      platform,
      publishedUrl,
      views: counts.views,
      likes: counts.likes,
      comments: counts.comments,
      shares: counts.shares,
      orders: counts.orders,
      clicks: counts.clicks,
      refunds: counts.refunds,
      grossRevenue: money.grossRevenue,
      refundAmount: money.refundAmount,
      commissionAmount: money.commissionAmount,
      currency,
      note: typeof raw.note === "string" ? raw.note.slice(0, 500) : null,
      publishedAt,
    },
  };
}

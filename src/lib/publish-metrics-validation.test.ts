import { describe, expect, it } from "vitest";
import { parsePublishMetricsInput } from "./publish-metrics-validation";

describe("publish metrics validation", () => {
  it("accepts valid metrics and normalizes URL and currency", () => {
    const result = parsePublishMetricsInput({
      platform: "wechat_channels",
      publishedUrl: "https://channels.weixin.qq.com/post/123",
      views: 1200,
      clicks: 80,
      orders: 6,
      refunds: 1,
      grossRevenue: 399.999,
      refundAmount: 39.9,
      commissionAmount: 28.5,
      publishedAt: 1797331200000,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.publishedUrl).toBe("https://channels.weixin.qq.com/post/123");
    expect(result.value.grossRevenue).toBe(400);
    expect(result.value.currency).toBe("CNY");
    expect(result.value.views).toBe(1200);
  });

  it.each([
    [{ views: -1 }, "negative count"],
    [{ clicks: 1.5 }, "fractional count"],
    [{ orders: "12" }, "string count"],
    [{ grossRevenue: -0.01 }, "negative amount"],
    [{ commissionAmount: Number.NaN }, "non-finite amount"],
    [{ publishedUrl: "javascript:alert(1)" }, "unsafe URL scheme"],
    [{ publishedUrl: "https://user:pass@example.com" }, "credential URL"],
    [{ publishedUrl: "not a URL" }, "malformed URL"],
    [{ currency: "usd" }, "invalid currency"],
    [{ currency: "USD" }, "unsupported currency for the China release"],
    [{ platform: "unknown" }, "unsupported platform"],
    [{ publishedAt: "yesterday" }, "invalid timestamp"],
    [{ note: 123 }, "non-string note"],
    [[], "non-object body"],
  ])("rejects %s (%s)", (input) => {
    expect(parsePublishMetricsInput(input).ok).toBe(false);
  });

  it("defaults omitted numeric fields to zero and allows no publish URL", () => {
    const result = parsePublishMetricsInput({ platform: "wechat_channels" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.views).toBe(0);
    expect(result.value.commissionAmount).toBe(0);
    expect(result.value.publishedUrl).toBeNull();
  });
});

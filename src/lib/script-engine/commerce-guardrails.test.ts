import { describe, expect, it } from "vitest";
import { buildUserPrompt } from "./prompts";

describe("commerce product-fact guardrails", () => {
  it("injects merchant evidence and forbids unsupported food claims", () => {
    const prompt = buildUserPrompt({
      productName: "原味坚果礼盒",
      category: "food",
      productDescription: "每日坚果组合",
      claimsEvidence: "配料表：核桃、腰果、巴旦木；净含量 500g；生产许可证编号见包装。",
      styleType: "drama",
      targetDuration: 30,
      platforms: "wechat_channels",
    });
    expect(prompt).toContain("商家提供的商品事实与宣传依据");
    expect(prompt).toContain("配料表：核桃、腰果、巴旦木");
    expect(prompt).toContain("不得编造功效");
    expect(prompt).toContain("不得伪装真实消费者证言");
  });
});

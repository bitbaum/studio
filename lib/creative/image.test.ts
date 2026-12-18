import { describe, expect, it } from "vitest";
import { drawAndStore, IMAGE_VENDORS, imageRouteFor } from "@/lib/creative/image";

describe("which own keys can draw", () => {
  it("are the vendors OrangeCat's Studio drew with, on the same default models", () => {
    expect(IMAGE_VENDORS.sort()).toEqual(["openai", "openrouter", "xai"]);
    expect(imageRouteFor("openai")).toEqual({ api: "images", model: "gpt-image-1" });
    expect(imageRouteFor("openrouter")?.api).toBe("openrouter-chat");
    expect(imageRouteFor("xai")?.baseUrl).toBe("https://api.x.ai/v1");
  });

  it("anything else says which keys work, and never calls a vendor", async () => {
    expect(imageRouteFor("anthropic")).toBeNull();
    const none = await drawAndStore("u", null, "a quiet station before sunrise");
    expect(none).toMatchObject({ ok: false, code: "NO_IMAGE_KEY" });
    const wrong = await drawAndStore(
      "u",
      { vendor: "anthropic", apiKey: "k", model: "m" },
      "a quiet station",
    );
    expect(wrong).toMatchObject({ ok: false, code: "NO_IMAGE_KEY" });
  });
});

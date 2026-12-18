import { describe, expect, it } from "vitest";
import { encodeImport, readImportedWorks } from "@/lib/creative/import";
import { newStudioWork, type StudioWork } from "@/lib/creative/works";
import { articleUrl, HANDOFF_TEXT_MAX, saveToThingsUrl } from "@/lib/orangecat";

const work = (over: Partial<StudioWork> = {}): StudioWork => ({
  ...newStudioWork(
    {
      feeling: "Früh im Frühling, première fois — 初恋",
      form: "poem",
      style: "spare",
      source: "AI-assisted draft",
      draft: { title: "The road before the bell", text: "line one\nline two" },
    },
    new Date("2026-12-18T10:00:00Z"),
  ),
  ...over,
});

describe("works brought over from OrangeCat's Studio", () => {
  it("round-trip through the address fragment, accents and all", () => {
    const works = [work(), work({ id: "b", draft: { title: "Zwei", text: "ü é 初" } })];
    expect(readImportedWorks(encodeImport(works))).toEqual(works);
  });

  it("drop what does not read as a work, and ignore any other fragment", () => {
    expect(readImportedWorks(encodeImport([{ nope: true }]))).toBeNull();
    expect(readImportedWorks("#import=%%%")).toBeNull();
    expect(readImportedWorks("#top")).toBeNull();
    expect(readImportedWorks(encodeImport([work(), { id: 1 }]))).toHaveLength(1);
  });
});

describe("links into OrangeCat", () => {
  it("save to My things carries OrangeCat's own document shape", () => {
    const url = new URL(saveToThingsUrl(work()));
    expect(url.pathname).toBe("/dashboard/things/save");
    expect(url.searchParams.get("title")).toBe("The road before the bell");
    expect(url.searchParams.get("tags")).toBe("studio,poem");
    expect(url.searchParams.get("content")).toContain("line one\nline two");
  });

  it("a long work arrives shortened, never as a link some apps would cut", () => {
    const long = work({ draft: { title: "Long", text: "x".repeat(HANDOFF_TEXT_MAX * 2) } });
    const body = new URL(articleUrl(long)).searchParams.get("body") ?? "";
    expect(body.length).toBeLessThanOrEqual(HANDOFF_TEXT_MAX + 3);
    expect(body.endsWith("…")).toBe(true);
  });

  it("an article carries the cover image when there is one", () => {
    const url = new URL(articleUrl(work({ image: "https://studio.orangecat.ch/api/images/x" })));
    expect(url.pathname).toBe("/articles/new");
    expect(url.searchParams.get("cover")).toBe("https://studio.orangecat.ch/api/images/x");
  });
});

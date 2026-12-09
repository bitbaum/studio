import { describe, expect, it } from "vitest";
import { readCreativeDraft } from "@/lib/creative/brief";
import { renderMusicWav } from "@/lib/creative/music";
import { addStudioWork, studioWorkToMarkdown, type StudioWork } from "@/lib/creative/works";
import { buildPublishWithCatUrl, buildShareToOrangeCatUrl } from "@/lib/orangecat";

describe("studio standalone creative domain", () => {
  it("parses creative drafts and synthesizes a valid RIFF WAV header for music scores", () => {
    const draft = readCreativeDraft(
      {
        title: "First Train",
        text: "Soft piano chords in the fog.",
        score: {
          bpm: 72,
          chords: [
            [57, 60, 64],
            [53, 57, 60],
            [48, 52, 55],
            [55, 59, 62],
          ],
          melody: [69, null, 72, 71, 67, null, 64, 67],
          texture: "soft",
        },
      },
      "music",
    );
    expect(draft).not.toBeNull();
    const wav = renderMusicWav(draft!.score!);
    expect(Buffer.from(wav.slice(0, 4)).toString("ascii")).toBe("RIFF");
    expect(wav.byteLength).toBeGreaterThan(44);
  });

  it("builds OrangeCat publish and share handoff URLs cleanly", () => {
    const work: StudioWork = {
      id: "w-1",
      feeling: "Fog on the platform",
      form: "poem",
      style: "",
      source: "studio",
      draft: { title: "Platform 3", text: "Cold rails\nWarm cup\nFirst light." },
      createdAt: "2026-12-09T02:00:00.000Z",
    };
    const list = addStudioWork([], work);
    expect(list).toHaveLength(1);
    expect(studioWorkToMarkdown(work)).toContain("# Platform 3");
    expect(buildShareToOrangeCatUrl(work)).toContain("/share?");
    expect(buildPublishWithCatUrl(work)).toContain("/dashboard/cat?prompt=");
  });
});

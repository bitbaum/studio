import { MORNING_SKETCH } from "@/lib/creative/music";
import { newStudioWork, type StudioWork } from "@/lib/creative/works";

/** The composed example keeps one id, so listening twice does not add it twice. */
export const SKETCH_ID = "morning-sketch";

/** The Studio's own example: heard without an AI request or a sign-in. */
export function morningSketchWork(
  words: Record<"feeling" | "style" | "title" | "text", string>,
): StudioWork {
  return newStudioWork(
    {
      feeling: words.feeling,
      form: "music",
      style: words.style,
      source: "Composed example · no AI request",
      draft: {
        title: words.title,
        text: words.text,
        score: MORNING_SKETCH,
      },
    },
    new Date(),
    SKETCH_ID,
  );
}

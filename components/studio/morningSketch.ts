import { MORNING_SKETCH } from "@/lib/creative/music";
import { newStudioWork, type StudioWork } from "@/lib/creative/works";

export const EXAMPLE =
  "Light sadness in the morning. Early spring in my hometown, walking to school, in love for the first time. They do not feel the same way.";

/** The composed example keeps one id, so listening twice does not add it twice. */
export const SKETCH_ID = "morning-sketch";

/** The Studio's own example: heard without an AI request or a sign-in. */
export function morningSketchWork(): StudioWork {
  return newStudioWork(
    {
      feeling: EXAMPLE,
      form: "music",
      style: "Soft, spare, bittersweet",
      source: "Composed example · no AI request",
      draft: {
        title: "The road before the bell",
        text: "A hesitant melody over warm minor chords. Space between the notes leaves the feeling unresolved; the last phrase almost returns home.",
        score: MORNING_SKETCH,
      },
    },
    new Date(),
    SKETCH_ID,
  );
}

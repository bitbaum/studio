/**
 * TABLES: two to five people answer the same question aloud, alone, for up to
 * a minute. Then their words are cut into one piece, which nobody wrote.
 *
 *   WHOSE WORDS    only theirs. The model chooses and arranges; `cut.ts` finds
 *                  every fragment in what somebody said, and drops the rest.
 *   WHO HEARS IT   the people at the table, and nobody else. There is no
 *                  public page for a piece.
 *   BEFORE         nobody sees another person's words until the piece is cut.
 *   AFTER          others get the finished piece. What was left out of it
 *                  is never sent to them: the server cuts the sound.
 *   UNTIL          the person who opened the table deletes it, or a speaker
 *                  takes their voice back, which removes the piece too. A
 *                  table that never became a piece goes after 30 days.
 */
export const MIN_SEATS = 2;
export const MAX_SEATS = 5;

export const TAKE_MAX_MS = 60_000;
export const TAKE_MIN_WORDS = 3;
export const TAKE_MAX_CHARS = 2_500;
/** Every take is stored as mono 16-bit WAV at this rate, whatever the phone recorded. */
export const SAMPLE_RATE = 24_000;
/** A minute of that, a second of grace, and the header. */
export const TAKE_MAX_BYTES = SAMPLE_RATE * 2 * 61 + 44;

export const QUESTION_MAX = 200;
export const NAME_MAX = 40;
export const UNFINISHED_DAYS = 30;
/** Tables one person can keep. */
export const TABLES_PER_PERSON = 50;
/** How often one table may ask the model, retries included. */
export const MAX_ATTEMPTS = 6;
/** A cut that has not finished by now was lost with its server; it may be asked again. */
export const CUT_STALE_MS = 4 * 60_000;

/** Ideas for a question, light and heavy. The words are in messages. The host's own
 * question comes first on the page; these are for whoever has none. */
export const QUESTIONS = [
  "childBelief",
  "bestLie",
  "laugh",
  "dream",
  "steal",
  "keep",
  "stranger",
  "ate",
  "night",
  "ninety",
  "abolish",
  "smell",
  "going",
  "notSaying",
  "home",
  "lastTime",
  "wrong",
  "hurting",
] as const;
/** How many ideas are shown at once; a different handful each time. */
export const IDEAS = 6;
export type QuestionKey = (typeof QUESTIONS)[number];

/** How far the table goes, chosen before anyone sits down. `raw` is for adults. */
export const TONES = ["gentle", "dark", "raw"] as const;
export type Tone = (typeof TONES)[number];

/** Each piece is cut three ways from the same words, so people can compare. */
export const FORMS = ["poem", "scene", "strange"] as const;
export type Form = (typeof FORMS)[number];

export type TableStatus = "open" | "cutting" | "done" | "stopped";

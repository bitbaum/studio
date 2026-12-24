import { FORMS, type Form } from "./rules";
import { bare, tokens, type Word } from "./words";

/**
 * From what the model answered to a piece made only of what was said.
 *
 * The model is asked for fragments, word for word. It is not trusted to have
 * done so: each fragment is looked up in the speaker's own words, and what is
 * kept is a RANGE of those words. A piece therefore cannot contain a word
 * nobody said, whatever the model wrote.
 */
export interface CutLine {
  seat: number;
  /** Words [from, to) of that seat's take. */
  from: number;
  to: number;
  /** A new stanza, a longer silence, starts with this line. */
  gap: boolean;
}
export interface Cut {
  form: Form;
  /** The title is somebody's words too. */
  title: Omit<CutLine, "gap">;
  lines: CutLine[];
}
export interface Speaker {
  seat: number;
  words: readonly Word[];
}

export type Verdict = "fine" | "care" | "stop";
export interface Reading {
  verdict: Verdict;
  cuts: Cut[];
}

const LINE_MAX = 18;
const LINES_MAX = 36;
const MIN_LINES = 3;
/** How often the same words may come back: a refrain, not a loop. */
const REPEAT_MAX = 3;

export const letterOf = (index: number): string => String.fromCharCode(65 + index);

/**
 * Where a fragment stands in a take: the longest run of its words found in a
 * row. A model that dropped an "um" from the middle leaves two runs, and the
 * longer one is still the speaker's. Under half the fragment is not a quote.
 */
export function locate(fragment: string, words: readonly Word[]): [number, number] | null {
  const want = tokens(fragment).map(bare);
  if (want.length === 0) return null;
  const have = words.map((word) => bare(word.w));
  let start = 0;
  let length = 0;
  for (let i = 0; i < have.length; i++) {
    for (let j = 0; j < want.length; j++) {
      let n = 0;
      while (i + n < have.length && j + n < want.length && have[i + n] === want[j + n]) n++;
      if (n > length) {
        start = i;
        length = n;
      }
    }
  }
  if (length === 0 || length * 2 <= want.length) return null;
  return [start, start + Math.min(length, LINE_MAX)];
}

/** "Do not publish me": a phone number or an address by mail is never a line. */
const CONTACT = /@|https?:|www\.|\d(?:[\s./-]?\d){5,}/i;

function readLine(raw: unknown, speakers: readonly Speaker[]): Omit<CutLine, "gap"> | null {
  if (typeof raw !== "string") return null;
  const match = /^\s*([A-E])\s*\d*\s*[:|]\s*(.+)$/s.exec(raw);
  if (!match) return null;
  const speaker = speakers[match[1]!.charCodeAt(0) - 65];
  if (!speaker) return null;
  const found = locate(match[2]!, speaker.words);
  if (!found) return null;
  const text = speaker.words
    .slice(found[0], found[1])
    .map((word) => word.w)
    .join(" ");
  if (CONTACT.test(text)) return null;
  return { seat: speaker.seat, from: found[0], to: found[1] };
}

function readCut(raw: unknown, speakers: readonly Speaker[]): Cut | null {
  if (!raw || typeof raw !== "object") return null;
  const { form, title, lines } = raw as Record<string, unknown>;
  if (!FORMS.includes(form as Form) || !Array.isArray(lines)) return null;

  const kept: CutLine[] = [];
  const times = new Map<string, number>();
  let gap = false;
  for (const entry of lines) {
    if (entry === "" || entry === null) {
      gap = kept.length > 0;
      continue;
    }
    const line = readLine(entry, speakers);
    if (!line || kept.length >= LINES_MAX) continue;
    const key = `${line.seat}:${line.from}:${line.to}`;
    const seen = times.get(key) ?? 0;
    if (seen >= REPEAT_MAX) continue;
    times.set(key, seen + 1);
    kept.push({ ...line, gap });
    gap = false;
  }
  if (kept.length < MIN_LINES) return null;

  // Everybody who spoke is in the piece. Somebody the model left out comes in
  // before the last line, with the first thing they said.
  for (const speaker of speakers) {
    if (kept.some((line) => line.seat === speaker.seat)) continue;
    const to = Math.min(speaker.words.length, 8);
    kept.splice(kept.length - 1, 0, { seat: speaker.seat, from: 0, to, gap: false });
  }

  const last = kept[kept.length - 1]!;
  const named = readLine(title, speakers) ?? { seat: last.seat, from: last.from, to: last.to };
  return {
    form: form as Form,
    title: { ...named, to: Math.min(named.to, named.from + 7) },
    lines: kept,
  };
}

/**
 * How well a cut holds together, by what can be counted: whether the voices
 * share it, whether they answer each other, and whether it is a selection
 * rather than everything that was said. It only decides which is shown first.
 */
export function score(cut: Cut, speakers: readonly Speaker[]): number {
  const size = (line: CutLine) => line.to - line.from;
  const total = cut.lines.reduce((sum, line) => sum + size(line), 0);
  const spoken = speakers.reduce((sum, speaker) => sum + speaker.words.length, 0);
  let evenness = 0;
  for (const speaker of speakers) {
    const share =
      cut.lines.filter((l) => l.seat === speaker.seat).reduce((sum, l) => sum + size(l), 0) / total;
    if (share > 0) evenness -= share * Math.log(share);
  }
  evenness /= Math.log(Math.max(2, speakers.length));
  const turns =
    cut.lines.filter((line, n) => n > 0 && line.seat !== cut.lines[n - 1]!.seat).length /
    Math.max(1, cut.lines.length - 1);
  const left = 1 - Math.min(1, total / Math.max(1, spoken));
  return (
    evenness + Math.min(turns, 0.8) + Math.min(left, 0.5) + Math.min(cut.lines.length, 12) / 12
  );
}

function parse(raw: string): Record<string, unknown> | null {
  const from = raw.indexOf("{");
  const to = raw.lastIndexOf("}");
  if (from < 0 || to <= from) return null;
  try {
    return JSON.parse(raw.slice(from, to + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** The model's answer, or null when there is nothing in it to use. Best cut first. */
export function readCuts(raw: string, speakers: readonly Speaker[]): Reading | null {
  const answer = parse(raw);
  if (!answer) return null;
  const verdict: Verdict =
    answer.verdict === "stop" ? "stop" : answer.verdict === "care" ? "care" : "fine";
  if (verdict === "stop") return { verdict, cuts: [] };
  const byForm = new Map<Form, Cut>();
  for (const entry of Array.isArray(answer.cuts) ? answer.cuts : []) {
    const cut = readCut(entry, speakers);
    if (cut && !byForm.has(cut.form)) byForm.set(cut.form, cut);
  }
  const cuts = [...byForm.values()].toSorted((a, b) => score(b, speakers) - score(a, speakers));
  return cuts.length > 0 ? { verdict, cuts } : null;
}

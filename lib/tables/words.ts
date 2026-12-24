/** One word somebody said, and when, in seconds from the start of their take. */
export interface Word {
  w: string;
  /** Null when it was typed, corrected, or never timed: it is shown, not heard. */
  from: number | null;
  to: number | null;
}

/** What two spellings of one word have in common: letters and digits, lower case. */
export const bare = (word: string): string =>
  word
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

/** Text as words; punctuation stays on its word, and a lone dash or quote is no word. */
export const tokens = (text: string): string[] =>
  text.split(/\s+/).filter((token) => bare(token) !== "");

interface Timed {
  word: string;
  start: number;
  end: number;
}

/**
 * The words a person confirmed, with the times the recogniser measured. The
 * two lists differ: the text carries punctuation, and a person may have put a
 * misheard word right. Words both lists have keep their time. A corrected run
 * takes the time between its neighbours, because that is where it was said.
 * A run that was added where nothing was said stays silent.
 */
export function align(text: string, timed: readonly Timed[]): Word[] {
  const said = tokens(text);
  const heard = timed.filter((t) => bare(t.word) !== "");
  const a = said.map(bare);
  const b = heard.map((t) => bare(t.word));

  // Longest common subsequence; a take is a minute, so a few hundred squared.
  const best = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      best[i]![j] =
        a[i] === b[j] ? best[i + 1]![j + 1]! + 1 : Math.max(best[i + 1]![j]!, best[i]![j + 1]!);
    }
  }

  const out: Word[] = [];
  let i = 0;
  let j = 0;
  const flush = (toI: number, toJ: number) => {
    const count = toI - i;
    const replaced = heard.slice(j, toJ);
    const first = replaced[0];
    const last = replaced[replaced.length - 1];
    for (let k = 0; k < count; k++) {
      const w = said[i + k]!;
      if (first && last) {
        const step = (last.end - first.start) / count;
        out.push({ w, from: first.start + step * k, to: first.start + step * (k + 1) });
      } else out.push({ w, from: null, to: null });
    }
    i = toI;
    j = toJ;
  };
  let x = 0;
  let y = 0;
  while (x < a.length && y < b.length) {
    if (a[x] === b[y]) {
      flush(x, y);
      out.push({ w: said[x]!, from: heard[y]!.start, to: heard[y]!.end });
      x++;
      y++;
      i = x;
      j = y;
    } else if (best[x + 1]![y]! >= best[x]![y + 1]!) x++;
    else y++;
  }
  flush(a.length, b.length);
  return out;
}

export const silent = (text: string): Word[] =>
  tokens(text).map((w) => ({ w, from: null, to: null }));

export const textOf = (words: readonly Word[]): string => words.map((word) => word.w).join(" ");

const PAUSE_S = 0.45;
const PHRASE_MAX = 14;

/** A take as phrases: broken where the speaker breathed, stopped or ended a sentence. */
export function phrases(words: readonly Word[]): string[] {
  const out: string[] = [];
  let run: string[] = [];
  words.forEach((word, n) => {
    run.push(word.w);
    const next = words[n + 1];
    const paused = next?.from != null && word.to != null && next.from - word.to >= PAUSE_S;
    if (!next || /[.!?…,;:]["'»”)]*$/.test(word.w) || paused || run.length >= PHRASE_MAX) {
      out.push(run.join(" "));
      run = [];
    }
  });
  return out;
}

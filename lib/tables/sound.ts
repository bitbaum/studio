import { encodeWav, WAV_HEADER } from "@/lib/wav";
import type { Cut } from "./cut";
import { SAMPLE_RATE } from "./rules";
import type { Word } from "./words";

/**
 * The piece as one recording, cut here and not in the browser: a browser that
 * did it would need every full take, including what its speaker left at the
 * table. Takes are plain WAV, so cutting is copying samples.
 */
export interface Take {
  seat: number;
  words: readonly Word[];
  /** Null for somebody who typed. */
  wav: Buffer | null;
}
/** When each line is heard, in seconds, for the words that move with it. */
export interface Beat {
  from: number;
  to: number;
}

const LEAD_S = 0.4;
const TAIL_S = 1.2;
const LINE_GAP_S = 0.32;
const STANZA_GAP_S = 1.1;
const PAD_BEFORE_S = 0.06;
const PAD_AFTER_S = 0.12;
const FADE_S = 0.012;
/** How long a word nobody recorded stays, before the next line. */
const READ_WORD_S = 0.38;
const LOUDNESS = 0.1;

/** Is this what our page records: mono, 16 bit, SAMPLE_RATE, plain PCM? */
export function isTakeWav(bytes: Buffer): boolean {
  return (
    bytes.length > WAV_HEADER &&
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.toString("latin1", 8, 16) === "WAVEfmt " &&
    bytes.readUInt32LE(16) === 16 &&
    bytes.readUInt16LE(20) === 1 &&
    bytes.readUInt16LE(22) === 1 &&
    bytes.readUInt32LE(24) === SAMPLE_RATE &&
    bytes.readUInt16LE(34) === 16 &&
    bytes.toString("latin1", 36, 40) === "data"
  );
}

export const secondsOf = (wav: Buffer): number => (wav.length - WAV_HEADER) / 2 / SAMPLE_RATE;

function samplesOf(wav: Buffer): Float32Array {
  const out = new Float32Array(Math.floor((wav.length - WAV_HEADER) / 2));
  for (let i = 0; i < out.length; i++) out[i] = wav.readInt16LE(WAV_HEADER + i * 2) / 32768;
  return out;
}

/** What to multiply a voice by, so a phone across the room sits beside one at the mouth. */
function gainOf(samples: Float32Array): number {
  let sum = 0;
  let count = 0;
  let peak = 0;
  for (const v of samples) {
    const size = Math.abs(v);
    if (size > peak) peak = size;
    // Silence would drag the average down and a pause would make a voice loud.
    if (size > 0.01) {
      sum += v * v;
      count++;
    }
  }
  if (count === 0) return 1;
  return Math.min(LOUDNESS / Math.sqrt(sum / count), 6, 0.95 / peak);
}

/** The stretch of a take a line covers, with a breath each side but never a neighbour's word. */
function spanOf(words: readonly Word[], from: number, to: number): [number, number] | null {
  const first = words[from]?.from;
  const last = words[to - 1]?.to;
  if (first == null || last == null || last <= first) return null;
  const before = words[from - 1]?.to ?? 0;
  const after = words[to]?.from ?? Infinity;
  return [
    first - Math.min(PAD_BEFORE_S, Math.max(0, first - before) / 2),
    last + Math.min(PAD_AFTER_S, Math.max(0, after - last) / 2),
  ];
}

interface Plan {
  beats: Beat[];
  seconds: number;
  heard: boolean;
  spans: ([number, number] | null)[];
}

/** The timing alone, which the page needs and which reads no audio. */
export function plan(cut: Cut, takes: readonly (Take & { hasWav?: boolean })[]): Plan {
  let at = LEAD_S;
  let heard = false;
  const spans: Plan["spans"] = [];
  const beats = cut.lines.map((line, n) => {
    const take = takes.find((t) => t.seat === line.seat);
    const span = take && (take.wav || take.hasWav) ? spanOf(take.words, line.from, line.to) : null;
    if (n > 0) at += line.gap ? STANZA_GAP_S : LINE_GAP_S;
    const from = at;
    at += span ? span[1] - span[0] : Math.max(1, (line.to - line.from) * READ_WORD_S);
    if (span) heard = true;
    spans.push(span);
    return { from, to: at };
  });
  return { beats, seconds: at + TAIL_S, heard, spans };
}

export function render(cut: Cut, takes: readonly Take[]): ArrayBuffer {
  const { beats, seconds, spans } = plan(cut, takes);
  const voices = new Map(
    takes.flatMap((take) => {
      if (!take.wav) return [];
      const samples = samplesOf(take.wav);
      return [[take.seat, { samples, gain: gainOf(samples) }] as const];
    }),
  );
  const out = new Float32Array(Math.ceil(seconds * SAMPLE_RATE));
  const fade = FADE_S * SAMPLE_RATE;
  cut.lines.forEach((line, n) => {
    const span = spans[n];
    const voice = voices.get(line.seat);
    if (!span || !voice) return;
    const source = Math.max(0, Math.round(span[0] * SAMPLE_RATE));
    const length = Math.min(
      Math.round((span[1] - span[0]) * SAMPLE_RATE),
      voice.samples.length - source,
    );
    const target = Math.round(beats[n]!.from * SAMPLE_RATE);
    for (let i = 0; i < length; i++) {
      const edge = Math.min(1, i / fade, (length - 1 - i) / fade);
      if (target + i < out.length) out[target + i] = voice.samples[source + i]! * voice.gain * edge;
    }
  });
  return encodeWav(out, SAMPLE_RATE);
}

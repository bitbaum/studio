import { describe, expect, it } from "vitest";
import { encodeWav } from "@/lib/wav";
import { locate, readCuts, type Cut } from "./cut";
import { cutMessages } from "./prompt";
import { SAMPLE_RATE } from "./rules";
import { isTakeWav, plan, render, secondsOf } from "./sound";
import { align, phrases, silent, textOf, type Word } from "./words";

const timed = (text: string, step = 0.5): Word[] =>
  text.split(" ").map((w, n) => ({ w, from: n * step, to: n * step + 0.4 }));
const heard = (text: string) =>
  timed(text).map(({ w, from, to }) => ({ word: w.replace(/\W/g, ""), start: from!, end: to! }));

const ANNA = silent("I left the keys on the kitchen table, and I never went back for them.");
const BEN = silent("My mother still sets the table for four. There are two of us.");
const speakers = [
  { seat: 1, words: ANNA },
  { seat: 3, words: BEN },
];
const answer = (cuts: unknown, verdict = "fine") => JSON.stringify({ thread: "x", verdict, cuts });

describe("align", () => {
  it("gives the confirmed words the times that were measured, punctuation and all", () => {
    const words = align("I left, slowly.", heard("I left slowly"));
    expect(words.map((w) => w.w)).toEqual(["I", "left,", "slowly."]);
    expect(words.map((w) => w.from)).toEqual([0, 0.5, 1]);
  });

  it("puts a corrected word where the misheard one was said", () => {
    const words = align("I loved him then", heard("I left him then"));
    expect(words[1]).toEqual({ w: "loved", from: 0.5, to: 0.9 });
    expect(words[2]).toMatchObject({ w: "him", from: 1 });
  });

  it("leaves a word nobody said without a time", () => {
    const words = align("I left him yesterday", heard("I left him"));
    expect(words[3]).toEqual({ w: "yesterday", from: null, to: null });
  });

  it("keeps the confirmed text whole, whatever was heard", () => {
    const text = "Ich habe dich – nie – gefragt, ob du’s wolltest!";
    expect(textOf(align(text, heard("ich hab nie gefragt ob du es wolltest")))).toBe(
      "Ich habe dich nie gefragt, ob du’s wolltest!",
    );
  });
});

describe("phrases", () => {
  it("breaks where the speaker stopped to breathe", () => {
    const words: Word[] = [
      { w: "I", from: 0, to: 0.1 },
      { w: "waited", from: 0.2, to: 0.6 },
      { w: "all", from: 1.6, to: 1.8 },
      { w: "night", from: 1.9, to: 2.2 },
    ];
    expect(phrases(words)).toEqual(["I waited", "all night"]);
  });
});

describe("every word was said", () => {
  it("finds a fragment whatever its case and punctuation", () => {
    expect(locate("the KEYS on the kitchen", ANNA)).toEqual([2, 7]);
  });

  it("keeps only the run the speaker really said", () => {
    const found = locate("on the kitchen table I never slept", ANNA)!;
    expect(textOf(ANNA.slice(...found))).toBe("on the kitchen table,");
  });

  it("drops what nobody said, and what somebody else said", () => {
    const reading = readCuts(
      answer([
        {
          form: "poem",
          title: "A: the heart is an empty kitchen",
          lines: [
            "A: I left the keys",
            "A: My mother still sets the table",
            "A: love is a house with no doors",
            "",
            "B: for four",
            "B: There are two of us",
            "C: I never went back",
          ],
        },
      ]),
      speakers,
    )!;
    const cut = reading.cuts[0]!;
    const said = cut.lines.map((line) =>
      textOf(speakers.find((s) => s.seat === line.seat)!.words.slice(line.from, line.to)),
    );
    expect(said).toEqual(["I left the keys", "for four.", "There are two of us."]);
    expect(cut.lines.map((line) => line.gap)).toEqual([false, true, false]);
    // The title nobody said became a line somebody did.
    expect(cut.title).toEqual({ seat: 3, from: 8, to: 13 });
  });

  it("leaves nobody out", () => {
    const { cuts } = readCuts(
      answer([
        { form: "scene", title: "", lines: ["A: I left", "A: the keys", "A: I never went back"] },
      ]),
      speakers,
    )!;
    expect(cuts[0]!.lines.map((line) => line.seat)).toEqual([1, 1, 3, 1]);
  });

  it("does not let a refrain become a loop", () => {
    const { cuts } = readCuts(
      answer([
        {
          form: "strange",
          title: "A: the keys",
          lines: [...Array.from({ length: 9 }, () => "A: the keys"), "B: two of us", "B: for four"],
        },
      ]),
      speakers,
    )!;
    expect(cuts[0]!.lines.filter((line) => line.seat === 1)).toHaveLength(3);
  });

  it("never uses a phone number or a mail address", () => {
    const words = silent("Call me on 079 123 45 67 or write to me@example.ch any time you want");
    const { cuts } = readCuts(
      answer([
        {
          form: "poem",
          title: "A: Call me",
          lines: [
            "A: 079 123 45 67",
            "A: write to me@example.ch",
            "A: any time",
            "A: you want",
            "B: for four",
          ],
        },
      ]),
      [{ seat: 1, words }, speakers[1]!],
    )!;
    const said = cuts[0]!.lines
      .filter((line) => line.seat === 1)
      .map((line) => textOf(words.slice(line.from, line.to)));
    expect(said).toEqual(["any time", "you want"]);
  });

  it("puts the cut that everybody shares before the one somebody fills", () => {
    const { cuts } = readCuts(
      answer([
        {
          form: "poem",
          title: "",
          lines: ["A: I left the keys", "A: on the kitchen table", "A: I never went back", "B: us"],
        },
        {
          form: "scene",
          title: "",
          lines: ["A: I left the keys", "B: for four", "A: I never went back", "B: There are two"],
        },
      ]),
      speakers,
    )!;
    expect(cuts.map((cut) => cut.form)).toEqual(["scene", "poem"]);
  });

  it("returns no cut when the table is stopped, and none for an answer that is no answer", () => {
    const lines = ["A: I left", "A: the keys", "B: for four"];
    expect(readCuts(answer([{ form: "poem", title: "", lines }], "stop"), speakers)).toEqual({
      verdict: "stop",
      cuts: [],
    });
    expect(readCuts("I am sorry, I cannot do that.", speakers)).toBeNull();
    expect(
      readCuts(answer([{ form: "poem", lines: ["A: nobody said this"] }]), speakers),
    ).toBeNull();
  });
});

describe("the prompt", () => {
  it("names nobody and says how far the table goes", () => {
    const [system, user] = cutMessages("What?", "gentle", speakers);
    expect(system!.content).toContain("GENTLE");
    expect(user!.content).toContain("A:\nI left the keys on the kitchen table,\n");
  });
});

describe("the sound", () => {
  const tone = (seconds: number, hz: number, volume: number) =>
    Buffer.from(
      encodeWav(
        Float32Array.from(
          { length: seconds * SAMPLE_RATE },
          (_, i) => volume * Math.sin((2 * Math.PI * hz * i) / SAMPLE_RATE),
        ),
        SAMPLE_RATE,
      ),
    );
  const cut: Cut = {
    form: "poem",
    title: { seat: 1, from: 0, to: 1 },
    lines: [
      { seat: 1, from: 2, to: 4, gap: false },
      { seat: 2, from: 0, to: 2, gap: false },
      { seat: 1, from: 0, to: 1, gap: true },
    ],
  };
  const takes = [
    { seat: 1, words: timed("one two three four"), wav: tone(2, 220, 0.02) },
    { seat: 2, words: silent("typed words"), wav: null },
  ];

  it("knows its own recordings from anything else", () => {
    expect(isTakeWav(takes[0]!.wav!)).toBe(true);
    expect(isTakeWav(Buffer.from("RIFF not really"))).toBe(false);
    expect(isTakeWav(Buffer.from(encodeWav(new Float32Array(100), 8_000)))).toBe(false);
  });

  it("plays each line at the time the page moves its words", () => {
    const { beats, seconds, heard: audible } = plan(cut, takes);
    const wav = Buffer.from(render(cut, takes));
    expect(audible).toBe(true);
    expect(secondsOf(wav)).toBeCloseTo(seconds, 2);
    const loudness = (from: number, to: number) => {
      let peak = 0;
      for (let i = Math.floor(from * SAMPLE_RATE); i < to * SAMPLE_RATE; i++)
        peak = Math.max(peak, Math.abs(wav.readInt16LE(44 + i * 2)));
      return peak;
    };
    // A quiet voice is brought up; what was typed, and the gaps, are silent.
    expect(loudness(beats[0]!.from + 0.05, beats[0]!.to - 0.05)).toBeGreaterThan(3_000);
    expect(loudness(beats[1]!.from, beats[1]!.to)).toBe(0);
    expect(loudness(beats[0]!.to + 0.01, beats[1]!.from)).toBe(0);
    expect(loudness(beats[2]!.from + 0.05, beats[2]!.to - 0.05)).toBeGreaterThan(3_000);
  });
});

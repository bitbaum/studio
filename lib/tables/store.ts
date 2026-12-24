import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, isNotNull, lt, ne, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import type { Cut } from "./cut";
import {
  CUT_STALE_MS,
  FORMS,
  MAX_ATTEMPTS,
  MIN_SEATS,
  TABLES_PER_PERSON,
  UNFINISHED_DAYS,
  type Form,
  type QuestionKey,
  type TableStatus,
  type Tone,
} from "./rules";
import { plan } from "./sound";
import { align, silent, textOf, type Word } from "./words";

const { table, tableSeat } = schema;
type TableRow = typeof table.$inferSelect;

export const newId = (): string => randomBytes(16).toString("base64url");
export const isTableId = (id: string): boolean => /^[\w-]{22}$/.test(id);
const hash = (key: string): string => createHash("sha256").update(key).digest("hex");

/** Who is asking: a signed-in person, a browser holding a seat's key, or neither. */
export interface Asker {
  userId: string | null;
  key: string | null;
}

/** Everything about a seat except the recording, which only `render` reads. */
const seatColumns = {
  number: tableSeat.number,
  name: tableSeat.name,
  keyHash: tableSeat.keyHash,
  userId: tableSeat.userId,
  heard: tableSeat.heard,
  words: tableSeat.words,
  favourite: tableSeat.favourite,
  hasWav: sql<boolean>`${tableSeat.audio} is not null`,
};
type SeatRow = Awaited<ReturnType<typeof seatsOf>>[number];

const seatsOf = (id: string) =>
  getDb()
    .select(seatColumns)
    .from(tableSeat)
    .where(eq(tableSeat.tableId, id))
    .orderBy(asc(tableSeat.number));

const isMine = (seat: SeatRow, asker: Asker): boolean =>
  (asker.userId !== null && seat.userId === asker.userId) ||
  (asker.key !== null && seat.keyHash === hash(asker.key));

export async function openTable(input: {
  hostUserId: string;
  name: string;
  questionKey: QuestionKey | null;
  question: string | null;
  tone: Tone;
  seats: number;
  locale: string;
}): Promise<{ id: string; key: string } | "full"> {
  const db = getDb();
  // Swept when somebody opens one, so an evening that never happened does not
  // keep anybody's voice.
  await db
    .delete(table)
    .where(
      and(
        ne(table.status, "done"),
        lt(table.createdAt, new Date(Date.now() - UNFINISHED_DAYS * 86_400_000)),
      ),
    );
  const [kept] = await db
    .select({ n: count() })
    .from(table)
    .where(eq(table.hostUserId, input.hostUserId));
  if ((kept?.n ?? 0) >= TABLES_PER_PERSON) return "full";
  const id = newId();
  const key = newId();
  const { name, ...row } = input;
  await db.transaction(async (tx) => {
    await tx.insert(table).values({ id, ...row });
    await tx
      .insert(tableSeat)
      .values({ tableId: id, number: 1, name, keyHash: hash(key), userId: input.hostUserId });
  });
  return { id, key };
}

export async function sit(
  id: string,
  asker: Asker,
  name: string,
): Promise<{ key: string } | "gone" | "full" | "started" | "seated"> {
  if (await seatFor(id, asker)) return "seated";
  const key = newId();
  return getDb().transaction(async (tx) => {
    // Two people taking the last chair at once: the row lock lets one in.
    const [row] = await tx.select().from(table).where(eq(table.id, id)).for("update");
    if (!row) return "gone";
    if (row.status !== "open") return "started";
    const taken = await tx
      .select({ number: tableSeat.number })
      .from(tableSeat)
      .where(eq(tableSeat.tableId, id));
    if (taken.length >= row.seats) return "full";
    const used = new Set(taken.map((seat) => seat.number));
    let number = 1;
    while (used.has(number)) number++;
    await tx
      .insert(tableSeat)
      .values({ tableId: id, number, name, keyHash: hash(key), userId: asker.userId });
    return { key };
  });
}

export async function seatFor(id: string, asker: Asker): Promise<SeatRow | null> {
  if (!isTableId(id)) return null;
  return (await seatsOf(id)).find((seat) => isMine(seat, asker)) ?? null;
}

const isSeat = (id: string, number: number) =>
  and(eq(tableSeat.tableId, id), eq(tableSeat.number, number));

/** Is the table still taking words? Asked under the row lock by everything that adds some. */
async function whileOpen(
  id: string,
  write: (
    tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
  ) => Promise<unknown>,
): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .select({ status: table.status })
      .from(table)
      .where(eq(table.id, id))
      .for("update");
    if (row?.status !== "open") return false;
    await write(tx);
    return true;
  });
}

/** A recording, before its speaker has read what was heard. Replaces an earlier one. */
export const keepTake = (id: string, number: number, audio: Buffer, heard: Word[]) =>
  whileOpen(id, (tx) =>
    tx.update(tableSeat).set({ audio, heard, words: null }).where(isSeat(id, number)),
  );

/** The speaker says yes to their words, as heard, put right, or typed. */
export const confirmTake = (id: string, seat: SeatRow, text: string, typed: boolean) => {
  const heard = (seat.heard as Word[] | null) ?? [];
  const timed = heard.flatMap((word) =>
    word.from != null && word.to != null ? [{ word: word.w, start: word.from, end: word.to }] : [],
  );
  return whileOpen(id, (tx) =>
    tx
      .update(tableSeat)
      .set(
        typed || !seat.hasWav
          ? { words: silent(text), audio: null, heard: null }
          : { words: align(text, timed) },
      )
      .where(isSeat(id, seat.number)),
  );
};

export interface CutJob {
  table: TableRow;
  speakers: { seat: number; words: Word[] }[];
}

/**
 * Take the table for cutting, once. `everybody` is the ordinary way: the last
 * person said yes. Without it the host starts with whoever has spoken.
 */
export async function claimCut(id: string, everybody: boolean): Promise<CutJob | null> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx.select().from(table).where(eq(table.id, id)).for("update");
    if (!row || row.attempts >= MAX_ATTEMPTS) return null;
    const lost =
      row.status === "cutting" && Date.now() - (row.cuttingAt?.getTime() ?? 0) > CUT_STALE_MS;
    if (row.status !== "open" && !lost) return null;
    const seats = await tx
      .select({ number: tableSeat.number, words: tableSeat.words })
      .from(tableSeat)
      .where(eq(tableSeat.tableId, id))
      .orderBy(asc(tableSeat.number));
    const spoke = seats.filter((seat) => seat.words !== null);
    if (spoke.length < MIN_SEATS || (everybody && spoke.length < row.seats)) return null;
    await tx
      .update(table)
      .set({ status: "cutting", cuttingAt: new Date(), attempts: row.attempts + 1 })
      .where(eq(table.id, id));
    return {
      table: row,
      speakers: spoke.map((seat) => ({ seat: seat.number, words: seat.words as Word[] })),
    };
  });
}

/** Written only while the table still waits for it: somebody may have left meanwhile. */
const whileCutting = (id: string) => and(eq(table.id, id), eq(table.status, "cutting"));

export async function finishCut(
  id: string,
  result: { cuts: Cut[]; care: boolean } | "stopped" | "failed",
): Promise<void> {
  const set =
    result === "failed"
      ? { status: "open" }
      : result === "stopped"
        ? { status: "stopped" }
        : { status: "done", cuts: result.cuts, care: result.care };
  await getDb().update(table).set(set).where(whileCutting(id));
}

export async function chooseCut(id: string, number: number, form: Form): Promise<void> {
  await getDb().update(tableSeat).set({ favourite: form }).where(isSeat(id, number));
}

type Writer = Pick<ReturnType<typeof getDb>, "update">;

/** Back to a table without a piece; the takes that are left stay. */
async function reopen(db: Writer, id: string): Promise<void> {
  await db
    .update(table)
    .set({ status: "open", cuts: null, care: false, cuttingAt: null })
    .where(eq(table.id, id));
  await db.update(tableSeat).set({ favourite: null }).where(eq(tableSeat.tableId, id));
}

/**
 * Somebody takes their voice back. Their recording and words go, and so does a
 * piece that contains them; the others can have theirs cut again.
 */
export async function leave(id: string, number: number): Promise<void> {
  await getDb().transaction(async (tx) => {
    await tx.select({ id: table.id }).from(table).where(eq(table.id, id)).for("update");
    await tx.delete(tableSeat).where(isSeat(id, number));
    await reopen(tx, id);
  });
}

export async function closeTable(id: string, hostUserId: string): Promise<boolean> {
  const gone = await getDb()
    .delete(table)
    .where(and(eq(table.id, id), eq(table.hostUserId, hostUserId)))
    .returning({ id: table.id });
  return gone.length > 0;
}

export interface TableView {
  id: string;
  questionKey: QuestionKey | null;
  question: string | null;
  tone: Tone;
  seats: number;
  status: TableStatus;
  isHost: boolean;
  /** The last attempt came to nothing, and it may be tried again. */
  failed: boolean;
  spent: boolean;
  people: { number: number; name: string; spoke: boolean }[];
  you: { number: number; heard: string | null; said: string | null; favourite: Form | null } | null;
  care: boolean;
  cuts: CutView[];
}
export interface CutView {
  form: Form;
  title: string;
  heard: boolean;
  seconds: number;
  lines: { seat: number; text: string; gap: boolean; from: number; to: number }[];
  chosenBy: string[];
}

/**
 * The table as this person may see it. Before the piece: who sits there and
 * who has spoken, never a word of what. After: the lines that are in it.
 * Somebody without a seat sees the question and the first name on the invitation.
 */
export async function viewTable(id: string, asker: Asker): Promise<TableView | null> {
  if (!isTableId(id)) return null;
  const [row] = await getDb().select().from(table).where(eq(table.id, id)).limit(1);
  if (!row) return null;
  const seats = await seatsOf(id);
  const mine = seats.find((seat) => isMine(seat, asker)) ?? null;
  const stale =
    row.status === "cutting" && Date.now() - (row.cuttingAt?.getTime() ?? 0) > CUT_STALE_MS;
  // Somebody who closed their account took their voice along, piece and all.
  const broken =
    row.status === "done" &&
    !(row.cuts as Cut[]).every((cut) =>
      cut.lines.every((line) => seats.some((seat) => seat.number === line.seat)),
    );
  if (broken) {
    await reopen(getDb(), id);
    return viewTable(id, asker);
  }
  const status = (stale ? "open" : row.status) as TableStatus;
  const cuts = mine && status === "done" ? (row.cuts as Cut[]) : [];
  const takes = seats.map((seat) => ({
    seat: seat.number,
    words: (seat.words as Word[] | null) ?? [],
    hasWav: seat.hasWav,
    wav: null,
  }));
  const wordsOf = (line: { seat: number; from: number; to: number }) =>
    textOf((takes.find((t) => t.seat === line.seat)?.words ?? []).slice(line.from, line.to));
  return {
    id,
    questionKey: row.questionKey as QuestionKey | null,
    question: row.question,
    tone: row.tone as Tone,
    seats: row.seats,
    status,
    isHost: asker.userId === row.hostUserId,
    failed: status === "open" && row.cuttingAt !== null,
    spent: row.attempts >= MAX_ATTEMPTS,
    people: seats.map((seat) => ({
      number: seat.number,
      name: seat.name,
      spoke: seat.words !== null,
    })),
    you: mine && {
      number: mine.number,
      heard: mine.heard ? textOf(mine.heard as Word[]) : null,
      said: mine.words ? textOf(mine.words as Word[]) : null,
      favourite: mine.favourite as Form | null,
    },
    care: mine !== null && row.care,
    cuts: cuts.map((cut) => {
      const timing = plan(cut, takes);
      return {
        form: cut.form,
        title: wordsOf(cut.title).replace(/[\s.,;:]+$/, ""),
        heard: timing.heard,
        seconds: timing.seconds,
        lines: cut.lines.map((line, n) => ({
          seat: line.seat,
          text: wordsOf(line),
          gap: line.gap,
          ...timing.beats[n]!,
        })),
        chosenBy: seats.filter((s) => s.favourite === cut.form).map((s) => s.name),
      };
    }),
  };
}

/** One cut and the recordings it is made from, for somebody at the table. */
export async function loadCut(id: string, form: string) {
  if (!FORMS.includes(form as Form)) return null;
  const [row] = await getDb()
    .select({ cuts: table.cuts })
    .from(table)
    .where(and(eq(table.id, id), eq(table.status, "done"), isNotNull(table.cuts)))
    .limit(1);
  const cut = (row?.cuts as Cut[] | undefined)?.find((c) => c.form === form);
  if (!cut) return null;
  const takes = await getDb()
    .select({ seat: tableSeat.number, words: tableSeat.words, wav: tableSeat.audio })
    .from(tableSeat)
    .where(eq(tableSeat.tableId, id));
  return { cut, takes: takes.map((t) => ({ ...t, words: (t.words as Word[] | null) ?? [] })) };
}

/** The tables somebody signed in sits at, newest first. */
export const tablesOf = (userId: string) =>
  getDb()
    .select({
      id: table.id,
      questionKey: table.questionKey,
      question: table.question,
      status: table.status,
      createdAt: table.createdAt,
    })
    .from(table)
    .innerJoin(tableSeat, eq(tableSeat.tableId, table.id))
    .where(eq(tableSeat.userId, userId))
    .orderBy(desc(table.createdAt))
    .limit(TABLES_PER_PERSON);

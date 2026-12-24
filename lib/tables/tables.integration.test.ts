import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeWav } from "@/lib/wav";
import type { TableView } from "./store";

/**
 * A table from the invitation to the piece, through the real routes and a real
 * Postgres. Only the browser (its cookies) and the model are played by the test.
 * DESTRUCTIVE like the accounts suite, and refuses the same way.
 */
const url = process.env.DATABASE_URL ?? "";
if (!url || !new URL(url).pathname.endsWith("_test")) {
  throw new Error("refusing to run: DATABASE_URL must name a *_test database");
}
process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex");
process.env.GROQ_API_KEY = "test";

/** Each person is a browser: a cookie jar, and perhaps a session. */
interface Person {
  jar: Map<string, string>;
  userId?: string;
}
let now: Person;
const later: (() => Promise<unknown>)[] = [];

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (name: string) => (now.jar.has(name) ? { value: now.jar.get(name) } : undefined),
    set: (name: string, value: string) => now.jar.set(name, value),
    delete: (name: string) => now.jar.delete(name),
  }),
}));
vi.mock("next/server", () => ({ after: (work: () => Promise<unknown>) => later.push(work) }));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => (now.userId ? { user: { id: now.userId } } : null),
}));
vi.mock("@/lib/auth/require", () => ({
  requireUser: async () =>
    now.userId
      ? { user: { id: now.userId } }
      : { response: Response.json({ error: "unauthorized" }, { status: 401 }) },
}));

const tables = await import("@/app/api/tables/route");
const one = await import("@/app/api/tables/[id]/route");
const seat = await import("@/app/api/tables/[id]/seat/route");
const take = await import("@/app/api/tables/[id]/take/route");
const cut = await import("@/app/api/tables/[id]/cut/route");

let spoken = "";
let model: () => string;
const asked: string[] = [];
vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
  if (String(input).endsWith("/audio/transcriptions")) {
    const words = spoken
      .split(" ")
      .map((word, n) => ({ word, start: n * 0.3, end: n * 0.3 + 0.25 }));
    return Response.json({ text: spoken, words });
  }
  asked.push(String(init?.body));
  return Response.json({ choices: [{ message: { content: model() }, finish_reason: "stop" }] });
});

const db = new Client({ connectionString: url });
beforeAll(async () => {
  await db.connect();
  await db.query("drop schema if exists public cascade; create schema public;");
  const dir = join(process.cwd(), "drizzle");
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.query(readFileSync(join(dir, file), "utf8"));
  for (const id of ["host", "other"])
    await db.query("insert into users (id, name, email) values ($1, $1, $1 || '@example.ch')", [
      id,
    ]);
});
afterAll(async () => {
  await db.end();
});

const host: Person = { jar: new Map(), userId: "host" };
const guest = (): Person => ({ jar: new Map() });
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const request = (method: string, body?: unknown, query = "") =>
  new Request(`https://studio.test/x${query}`, {
    method,
    ...(body !== undefined && {
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
  });
const as = <T>(person: Person, work: () => Promise<T>): Promise<T> => {
  now = person;
  return work();
};
const open = async (more: object = {}) => {
  const response = await as(host, () =>
    tables.POST(
      request("POST", {
        name: "Ana",
        questionKey: "hurting",
        question: null,
        tone: "dark",
        seats: 2,
        locale: "en",
        ...more,
      }),
    ),
  );
  expect(response.status).toBe(200);
  return ((await response.json()) as { id: string }).id;
};
const view = async (person: Person, id: string) =>
  (await (await as(person, () => one.GET(request("GET"), at(id)))).json()) as TableView;
const sit = (person: Person, id: string, name = "Ben", adult = false) =>
  as(person, () => seat.POST(request("POST", { name, adult }), at(id)));
const record = (person: Person, id: string, words: string) => {
  spoken = words;
  const form = new FormData();
  const samples = new Float32Array(24_000 * 5).fill(0.1);
  form.set("audio", new Blob([encodeWav(samples, 24_000)]), "take.wav");
  return as(person, () => take.POST(request("POST", form), at(id)));
};
const say = async (person: Person, id: string, words: string) => {
  expect((await record(person, id, words)).status).toBe(200);
  const yes = await as(person, () => take.PUT(request("PUT", { text: words }), at(id)));
  expect(yes.status).toBe(200);
};
const settle = async () => {
  for (const work of later.splice(0)) await work();
};

const ANA = "I left the keys on the table and closed the door";
const BEN = "My mother still sets a plate for him every night";
beforeEach(() => {
  later.length = 0;
  asked.length = 0;
  model = () =>
    JSON.stringify({
      verdict: "fine",
      cuts: [
        {
          form: "poem",
          title: "B: a plate for him",
          lines: ["A: I left the keys", "B: every night", "", "A: closed the door", "A: invented"],
        },
      ],
    });
});

describe("a table", () => {
  it("needs an account to open, and only the link to join", async () => {
    const response = await as(guest(), () => tables.POST(request("POST", {})));
    expect(response.status).toBe(401);
    const id = await open();
    const ben = guest();
    expect((await sit(ben, id)).status).toBe(200);
    expect((await view(ben, id)).people.map((p) => p.name)).toEqual(["Ana", "Ben"]);
  });

  it("goes from two answers to one piece both of them get", async () => {
    const id = await open();
    const ben = guest();
    await sit(ben, id);
    await say(host, id, ANA);

    // Ben can see that Ana has spoken, and nothing of what she said.
    const before = await as(ben, () => one.GET(request("GET"), at(id)));
    const text = await before.text();
    expect(text).toContain('"spoke":true');
    expect(text).not.toContain("keys");
    expect(later).toHaveLength(0);

    await say(ben, id, BEN);
    expect((await view(ben, id)).status).toBe("cutting");
    await settle();

    for (const person of [host, ben]) {
      const { status, cuts } = await view(person, id);
      expect(status).toBe("done");
      expect(cuts[0]!.title).toBe("a plate for him");
      expect(cuts[0]!.lines.map((line) => line.text)).toEqual([
        "I left the keys",
        "every night",
        "closed the door",
      ]);
      const sound = await as(person, () =>
        cut.GET(request("GET", undefined, "?form=poem"), at(id)),
      );
      expect(sound.headers.get("content-type")).toBe("audio/wav");
      expect((await sound.arrayBuffer()).byteLength).toBeGreaterThan(24_000);
    }
    // The model saw letters, not names.
    expect(asked).toHaveLength(1);
    expect(asked[0]).not.toContain("Ben");
  });

  it("tells somebody without a seat nothing, not even afterwards", async () => {
    const id = await open();
    const ben = guest();
    await sit(ben, id);
    await say(host, id, ANA);
    await say(ben, id, BEN);
    await settle();
    const stranger = guest();
    const seen = await view(stranger, id);
    expect(seen.you).toBeNull();
    expect(seen.cuts).toEqual([]);
    const sound = await as(stranger, () =>
      cut.GET(request("GET", undefined, "?form=poem"), at(id)),
    );
    expect(sound.status).toBe(403);
    expect((await sit(stranger, id, "Eve")).status).toBe(409);
  });

  it("gives the last chair to one person", async () => {
    const id = await open();
    const [a, b] = [guest(), guest()];
    const first = sit(a, id, "A");
    const second = sit(b, id, "B");
    expect([(await first).status, (await second).status].toSorted()).toEqual([200, 409]);
  });

  it("keeps a raw table for adults", async () => {
    const id = await open({ tone: "raw", adult: true });
    expect((await sit(guest(), id)).status).toBe(403);
    expect((await sit(guest(), id, "Ben", true)).status).toBe(200);
  });

  it("deletes a voice, and the piece with it, when its speaker leaves", async () => {
    const id = await open();
    const ben = guest();
    await sit(ben, id);
    await say(host, id, ANA);
    await say(ben, id, BEN);
    await settle();
    expect((await as(ben, () => seat.DELETE(request("DELETE"), at(id)))).status).toBe(200);
    const after = await view(host, id);
    expect(after).toMatchObject({ status: "open", cuts: [], failed: false });
    expect(after.people).toHaveLength(1);
    const { rows } = await db.query(
      "select count(*)::int as n from table_seats where table_id = $1 and audio is not null",
      [id],
    );
    expect(rows[0].n).toBe(1);
    // The chair is free, and the next answer makes a new piece.
    const cleo = guest();
    expect((await sit(cleo, id, "Cleo")).status).toBe(200);
    await say(cleo, id, BEN);
    await settle();
    expect((await view(cleo, id)).status).toBe("done");
  });

  it("keeps what was said when the model fails, and tries again when asked", async () => {
    model = () => "I would rather not.";
    const id = await open();
    const ben = guest();
    await sit(ben, id);
    await say(host, id, ANA);
    await say(ben, id, BEN);
    await settle();
    expect(await view(ben, id)).toMatchObject({ status: "open", failed: true });
    model = () =>
      JSON.stringify({
        verdict: "care",
        cuts: [
          { form: "scene", title: "", lines: ["A: the keys", "B: every night", "A: the door"] },
        ],
      });
    expect((await as(ben, () => cut.POST(request("POST"), at(id)))).status).toBe(200);
    await settle();
    expect(await view(ben, id)).toMatchObject({ status: "done", care: true });
  });

  it("cuts nothing when something said here must not be passed on", async () => {
    model = () => JSON.stringify({ verdict: "stop", cuts: [] });
    const id = await open();
    const ben = guest();
    await sit(ben, id);
    await say(host, id, ANA);
    await say(ben, id, BEN);
    await settle();
    expect(await view(ben, id)).toMatchObject({ status: "stopped", cuts: [] });
  });

  it("lets the host begin early, but not alone, and nobody else", async () => {
    const id = await open({ seats: 4 });
    const ben = guest();
    await sit(ben, id);
    await say(host, id, ANA);
    expect((await as(host, () => cut.POST(request("POST"), at(id)))).status).toBe(409);
    await say(ben, id, BEN);
    expect((await as(ben, () => cut.POST(request("POST"), at(id)))).status).toBe(409);
    expect((await as(host, () => cut.POST(request("POST"), at(id)))).status).toBe(200);
  });

  it("refuses another site's form, a silent recording and a file that is no recording", async () => {
    const id = await open();
    const foreign = new Request("https://studio.test/x", {
      method: "DELETE",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect((await as(host, () => one.DELETE(foreign, at(id)))).status).toBe(403);
    expect((await record(host, id, "")).status).toBe(422);
    const form = new FormData();
    form.set("audio", new Blob(["not a recording"]));
    expect((await as(host, () => take.POST(request("POST", form), at(id)))).status).toBe(400);
  });

  it("goes for good when the host deletes it, and only the host can", async () => {
    const id = await open();
    const other: Person = { jar: new Map(), userId: "other" };
    expect((await as(other, () => one.DELETE(request("DELETE"), at(id)))).status).toBe(404);
    expect((await as(host, () => one.DELETE(request("DELETE"), at(id)))).status).toBe(200);
    const { rows } = await db.query("select 1 from table_seats where table_id = $1", [id]);
    expect(rows).toEqual([]);
  });

  it("takes a piece apart when somebody in it closes their account", async () => {
    const id = await open();
    const other: Person = { jar: new Map(), userId: "other" };
    await sit(other, id, "Other");
    await say(host, id, ANA);
    await say(other, id, BEN);
    await settle();
    await db.query("delete from users where id = 'other'");
    expect(await view(host, id)).toMatchObject({ status: "open", cuts: [] });
  });
});

import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });
import { user } from "@bitbaum/accountkit/auth/schema";
export * from "@bitbaum/accountkit/auth/schema";
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
};
export const modelKey = pgTable("model_keys", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  vendor: text("vendor").notNull(),
  model: text("model").notNull(),
  sealedKey: text("sealed_key").notNull(),
  hint: text("hint").notNull(),
  ...timestamps,
});

/**
 * A signed-in person's works, so they follow them to every device. The work is
 * stored as the client keeps it (StudioWork, validated on the way in), keyed
 * by its own id: the device and the server agree on what one work is.
 */
export const studioWork = pgTable(
  "studio_works",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    work: jsonb("work").notNull(),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.id] }),
    index("studio_works_user_idx").on(t.userId, t.createdAt),
  ],
);

/**
 * A generated image, served at /api/images/<id> (a public address, as the
 * Studio says beside the button). Owned by the person whose key made it.
 */
export const studioImage = pgTable("studio_images", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  mimeType: text("mime_type").notNull(),
  bytes: bytea("bytes").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * A table: two to five people answer one question aloud, and their words are
 * cut into one piece (lib/tables/rules.ts says who may hear what, and until
 * when). The id is unguessable and is the invitation.
 */
export const table = pgTable(
  "tables",
  {
    id: text("id").primaryKey(),
    hostUserId: text("host_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** A question on offer, or the host's own words; exactly one of the two. */
    questionKey: text("question_key"),
    question: text("question"),
    tone: text("tone").notNull(),
    locale: text("locale").notNull(),
    seats: integer("seats").notNull(),
    status: text("status").notNull().default("open"),
    /** The cuts, as ranges of the speakers' own words. Never text of their own. */
    cuts: jsonb("cuts"),
    care: boolean("care").notNull().default(false),
    attempts: integer("attempts").notNull().default(0),
    cuttingAt: timestamp("cutting_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("tables_host_idx").on(t.hostUserId, t.createdAt)],
);

/** A place at a table. A guest needs no account: the browser holds a key, we hold its hash. */
export const tableSeat = pgTable(
  "table_seats",
  {
    tableId: text("table_id")
      .notNull()
      .references(() => table.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull(),
    userId: text("user_id").references(() => user.id, { onDelete: "cascade" }),
    /** Mono WAV (lib/tables/sound.ts); null for somebody who typed. */
    audio: bytea("audio"),
    /** What the recogniser heard, with times, until the speaker has read it. */
    heard: jsonb("heard"),
    /** The words the speaker said yes to. Null until then. */
    words: jsonb("words"),
    /** Which of the cuts this person likes best. */
    favourite: text("favourite"),
    ...timestamps,
  },
  (t) => [
    primaryKey({ columns: [t.tableId, t.number] }),
    uniqueIndex("table_seats_key_idx").on(t.tableId, t.keyHash),
    index("table_seats_user_idx").on(t.userId),
  ],
);

export type User = typeof user.$inferSelect;
export type ModelKey = typeof modelKey.$inferSelect;

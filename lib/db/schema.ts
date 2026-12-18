import {
  customType,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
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

export type User = typeof user.$inferSelect;
export type ModelKey = typeof modelKey.$inferSelect;

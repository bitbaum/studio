import { slidingWindow, toHeaders, type LimitResult } from "limitkit";
/** App-only budgets; account limits and proxy/recipient keys belong to accountkit. */
export const limits = {
  ai: slidingWindow({ limit: 20, windowMs: 60 * 60_000 }),
  /** Turns in the chat: many short ones, unlike a whole work. */
  chat: slidingWindow({ limit: 40, windowMs: 60 * 60_000 }),
  modelProbe: slidingWindow({ limit: 20, windowMs: 10 * 60_000 }),
  /** Saving works: every create, revision and image is one save. */
  works: slidingWindow({ limit: 300, windowMs: 60 * 60_000 }),
  images: slidingWindow({ limit: 20, windowMs: 60 * 60_000 }),
  /** Opening a table, by person. */
  tables: slidingWindow({ limit: 20, windowMs: 24 * 60 * 60_000 }),
  /** Sitting down, by address: a guest has no account to count by. */
  seats: slidingWindow({ limit: 30, windowMs: 60 * 60_000 }),
  /** Recordings sent to be written down, by address. A household shares one. */
  takes: slidingWindow({ limit: 40, windowMs: 60 * 60_000 }),
};
export function tooMany(result: LimitResult): Response {
  return Response.json(
    { error: "rate_limited", retryAfterSeconds: result.retryAfterSeconds },
    { status: 429, headers: { ...toHeaders(result), "Cache-Control": "no-store" } },
  );
}

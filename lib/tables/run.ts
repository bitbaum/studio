import { ChainExhaustedError, complete, createHealthTracker, type Env } from "@bitbaum/ai-kit";
import { byokChain } from "@bitbaum/ai-kit/byok";
import { createTranslator } from "next-intl";
import { toLocale } from "@/i18n/routing";
import { freeLinks } from "@/lib/ai";
import { loadOwnModel } from "@/lib/own-model";
import { SITE } from "@/lib/site";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";
import { readCuts, type Reading } from "./cut";
import { cutMessages } from "./prompt";
import type { QuestionKey, Tone } from "./rules";
import { finishCut, type CutJob } from "./store";

const MESSAGES = { en, de, fr };
const health = createHealthTracker();

export function questionText(
  row: { questionKey: string | null; question: string | null },
  locale: string,
): string {
  const known = toLocale(locale);
  const t = createTranslator({
    locale: known,
    messages: MESSAGES[known] as typeof en,
    namespace: "Tables",
  });
  return row.question ?? t(`questions.${row.questionKey as QuestionKey}`);
}

/**
 * Ask once, and once more if the answer held nothing usable. Runs after the
 * response, for a person who just pressed "yes": never on a schedule. The
 * host's own model, if they have one, otherwise the free chain.
 */
export async function runCut(job: CutJob, fetchImpl?: typeof fetch): Promise<void> {
  const { table, speakers } = job;
  let reading: Reading | null = null;
  try {
    const own = await loadOwnModel(table.hostUserId).catch(() => null);
    const route: {
      chain: ReturnType<typeof freeLinks>;
      env: Env;
      extraHeaders?: Record<string, string>;
    } = own
      ? byokChain(own, { url: SITE.url, title: SITE.title })
      : { chain: freeLinks(process.env), env: process.env };
    if (route.chain.length > 0) {
      const messages = cutMessages(questionText(table, table.locale), table.tone as Tone, speakers);
      for (let round = 0; round < 2 && !reading; round++) {
        const answer = await complete({
          ...route,
          health: own ? undefined : health,
          feature: "tables-cut",
          messages,
          maxTokens: 4_000,
          temperature: 0.9,
          timeoutMs: 60_000,
          fetchImpl,
        });
        reading = readCuts(answer.text, speakers);
      }
    }
  } catch (error) {
    // The kind of failure only: a model's error can quote what it was sent.
    if (!(error instanceof ChainExhaustedError)) {
      console.error(`[tables] cut failed: ${error instanceof Error ? error.name : "unknown"}`);
    }
  }
  await finishCut(
    table.id,
    !reading
      ? "failed"
      : reading.verdict === "stop"
        ? "stopped"
        : { cuts: reading.cuts, care: reading.verdict === "care" },
  );
}

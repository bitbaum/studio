"use client";

import { readEventStream } from "@bitbaum/ai-kit/sse";
import { localConversationStore } from "@bitbaum/chatkit";
import {
  ChatApp,
  ChatTurnError,
  type ChatMessageData,
  type ChatTransport,
} from "@bitbaum/chatkit/react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { buttonQuiet } from "@/components/ui";
import { useRouter } from "@/i18n/navigation";
import { call, problemOf } from "@/lib/call";
import { REMEMBERED, TURN_MAX, type ChatEvent, type Turn } from "@/lib/chat";
import { ROUTES } from "@/lib/routes";
import { handOver } from "@/lib/creative/handover";
import { useChatLabels } from "./useChatLabels";

const STARTERS = ["feeling", "stuck", "lines", "question"] as const;

/** Talk an idea through; then take what you said to the page that makes a work of it. */
export function StudioChat() {
  const t = useTranslations("Chat");
  const problem = useTranslations("Problems");
  const locale = useLocale();
  const router = useRouter();
  const labels = useChatLabels();
  // On this device only: a half idea is nobody else's business.
  const [store] = useState(() => localConversationStore({ key: "studio-chat" }));

  const transport = useCallback<ChatTransport>(
    async ({ text, history, signal, update }) => {
      const turns: Turn[] = history.flatMap(({ role, content }) =>
        content.trim() ? [{ role, content: content.trim().slice(0, TURN_MAX) }] : [],
      );
      const messages = [
        ...turns.slice(-REMEMBERED),
        { role: "user", content: text.slice(0, TURN_MAX) },
      ];
      const response = await call("/api/chat", "POST", { messages }, signal).catch(
        (error: unknown) => {
          if (signal.aborted) throw error;
          const kind = problemOf(error);
          throw new ChatTurnError(problem(kind), { kind, retry: kind !== "not_configured" });
        },
      );
      let content = "";
      await readEventStream<ChatEvent>(response.body!, (event) => {
        if (event.type === "error") throw new ChatTurnError(problem("busy"), { kind: "busy" });
        content += event.text;
        update({ text: content });
      });
      if (!content) throw new ChatTurnError(problem("unknown"));
      return { content };
    },
    [problem],
  );

  const make = (messages: readonly ChatMessageData[]) => {
    const said = messages.filter(({ role }) => role === "user").map(({ content }) => content);
    handOver(said.join("\n\n"));
    router.push(ROUTES.home);
  };

  return (
    <ChatApp
      name={t("title")}
      store={store}
      transport={transport}
      fill="parent"
      locale={locale}
      placeholder={t("placeholder")}
      startersTitle={t("empty")}
      starters={STARTERS.map((key) => t(`starter.${key}`))}
      footnote={t("footnote")}
      labels={labels.app}
      talk={{ labels: labels.talk }}
      composer={{
        attach: false, // experience-exempt: the free models here read words only
        voice: { transcribeUrl: "/api/transcribe" },
        labels: labels.composer,
      }}
      thread={{
        labels: labels.thread,
        after: (messages) =>
          messages.at(-1)?.role === "assistant" && (
            <button type="button" className={buttonQuiet} onClick={() => make(messages)}>
              {t("make")}
            </button>
          ),
      }}
    />
  );
}

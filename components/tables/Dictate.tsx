"use client";

import { DictationField, type DictationFieldProps } from "@bitbaum/chatkit/react";
import { useTranslations } from "next-intl";

/** chatkit's field with the microphone, saying its few words in the reader's language. */
export function Dictate(props: Omit<DictationFieldProps, "voice" | "labels">) {
  const t = useTranslations("Dictation");
  return (
    <DictationField
      {...props}
      voice={{ transcribeUrl: "/api/transcribe" }}
      labels={{
        voice: t("voice"),
        voiceStop: t("stop"),
        cancelRecording: t("cancel"),
        confirmRecording: t("confirm"),
        transcribing: t("transcribing"),
        listening: t("listening"),
        retryTake: t("retry"),
        dismiss: t("dismiss"),
        dictation: {
          mic: t("problem.mic"),
          silence: t("problem.silence"),
          unavailable: t("problem.unavailable"),
          busy: t("problem.busy"),
        },
      }}
    />
  );
}

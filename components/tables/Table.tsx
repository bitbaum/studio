"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { button, buttonQuiet, errorText, link, notice } from "@/components/ui";
import { Link, useRouter } from "@/i18n/navigation";
import { call } from "@/lib/call";
import { ROUTES } from "@/lib/routes";
import { MIN_SEATS } from "@/lib/tables/rules";
import type { TableView } from "@/lib/tables/store";
import { Adult, Name } from "./OpenTable";
import { Piece } from "./Piece";
import { RoundTable } from "./RoundTable";
import { Speak } from "./Speak";
import { useTable } from "./useTable";
import { useTask } from "./useTask";

/** One table, from the invitation to the piece. The server says which moment it is. */
export function Table({ first, myName }: { first: TableView; myName: string }) {
  const t = useTranslations("Tables");
  const problem = useTranslations("Problems");
  const { table, gone, refresh } = useTable(first);
  const [again, setAgain] = useState(false);
  const question = table.question ?? t(`questions.${table.questionKey!}`);

  if (gone) {
    return (
      <div className="grid justify-items-start gap-4">
        <p className="text-xl">{problem("gone")}</p>
        <Link href={ROUTES.tables} className={button}>
          {t("another")}
        </Link>
      </div>
    );
  }

  const speaking = table.status === "open" && table.you && (table.you.said === null || again);
  return (
    <div className="grid gap-10">
      {table.status === "done" && table.you ? (
        <Piece table={table} question={question} refresh={refresh} />
      ) : (
        <>
          <h1 className="font-display text-display-2 text-balance">{question}</h1>
          {!table.you ? (
            <SitDown table={table} myName={myName} refresh={refresh} />
          ) : speaking ? (
            <Speak
              table={table}
              done={async () => {
                await refresh();
                setAgain(false);
              }}
            />
          ) : (
            <Waiting table={table} refresh={refresh} speakAgain={() => setAgain(true)} />
          )}
        </>
      )}
      {(table.questionKey === "hurting" || table.care || table.status === "stopped") && <Help />}
      {table.you && <Goodbye table={table} refresh={refresh} />}
    </div>
  );
}

function SitDown({
  table,
  myName,
  refresh,
}: {
  table: TableView;
  myName: string;
  refresh: () => Promise<void>;
}) {
  const t = useTranslations("Tables");
  const problem = useTranslations("Problems");
  const [name, setName] = useState(myName);
  const [adult, setAdult] = useState(false);
  const { busy, failed, run } = useTask();
  const raw = table.tone === "raw";
  if (table.status !== "open" || table.people.length >= table.seats) {
    return (
      <div className="grid justify-items-start gap-4">
        <p>{problem(table.status === "open" ? "full" : "started")}</p>
        <Link href={ROUTES.tables} className={button}>
          {t("another")}
        </Link>
      </div>
    );
  }
  return (
    <div className="grid items-center gap-10 sm:grid-cols-2">
      <RoundTable table={table} label={t("around", { count: table.people.length })} />
      <form
        className="grid gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await call(`/api/tables/${table.id}/seat`, "POST", { name, adult });
            await refresh();
          });
        }}
      >
        <p>{t("invited")}</p>
        <p className="text-fg-secondary">{t(`tones.${table.tone}.note`)}</p>
        <Name value={name} onChange={setName} />
        {raw && <Adult checked={adult} onChange={setAdult} />}
        {failed && (
          <p role="alert" className={errorText}>
            {problem(failed)}
          </p>
        )}
        <button className={button} disabled={busy || !name.trim() || (raw && !adult)}>
          {t("sit")}
        </button>
      </form>
    </div>
  );
}

function Waiting({
  table,
  refresh,
  speakAgain,
}: {
  table: TableView;
  refresh: () => Promise<void>;
  speakAgain: () => void;
}) {
  const t = useTranslations("Tables");
  const problem = useTranslations("Problems");
  const { busy, failed, run } = useTask();
  const spoke = table.people.filter((person) => person.spoke).length;
  const everybody = spoke === table.seats;
  const empty = table.seats - table.people.length;
  const cut = () =>
    run(async () => {
      await call(`/api/tables/${table.id}/cut`, "POST");
      await refresh();
    });

  if (table.status === "stopped") return <p className={notice}>{t("stopped")}</p>;
  const cutting = table.status === "cutting";
  return (
    <div className="grid items-center gap-10 sm:grid-cols-2">
      <RoundTable table={table} label={t("around", { count: table.people.length })}>
        {cutting && (
          <span
            className="size-3 rounded-full bg-fg-primary motion-safe:animate-ping"
            aria-hidden="true"
          />
        )}
      </RoundTable>
      <div className="grid justify-items-start gap-5">
        <p role="status" className="text-xl">
          {cutting
            ? t("cutting")
            : table.failed && everybody
              ? t(table.spent ? "spent" : "failed")
              : t("waiting", { spoke, seats: table.seats })}
        </p>
        {!cutting && empty > 0 && <Invite />}
        {failed && (
          <p role="alert" className={errorText}>
            {problem(failed)}
          </p>
        )}
        {!cutting && !table.spent && everybody && (
          <button className={button} disabled={busy} onClick={cut}>
            {t("tryAgain")}
          </button>
        )}
        {!cutting && !table.spent && !everybody && table.isHost && spoke >= MIN_SEATS && (
          <button className={buttonQuiet} disabled={busy} onClick={cut}>
            {t("startNow", { count: spoke })}
          </button>
        )}
        {!cutting && (
          <button className={link} onClick={speakAgain}>
            {t("speakAgain")}
          </button>
        )}
      </div>
    </div>
  );
}

function Invite() {
  const t = useTranslations("Tables");
  const [copied, setCopied] = useState(false);
  return (
    <button
      className={button}
      onClick={async () => {
        const url = window.location.href;
        // The phone's own sheet where there is one; it knows the person's chats.
        if (navigator.share && matchMedia("(pointer: coarse)").matches) {
          await navigator.share({ url }).catch(() => undefined);
          return;
        }
        await navigator.clipboard.writeText(url).then(
          () => setCopied(true),
          () => undefined,
        );
      }}
    >
      {t(copied ? "copied" : "invite")}
    </button>
  );
}

function Help() {
  const t = useTranslations("Tables");
  return (
    <p className={notice}>
      {t.rich("help", {
        lines: (words) => (
          <a
            className="underline underline-offset-4"
            href="https://findahelpline.com"
            rel="noreferrer"
            target="_blank"
          >
            {words}
          </a>
        ),
        swiss: (words) => (
          <a
            className="underline underline-offset-4"
            href="https://www.143.ch"
            rel="noreferrer"
            target="_blank"
          >
            {words}
          </a>
        ),
      })}
    </p>
  );
}

/** Take one's voice back, or for the host, clear the table. Said first, done second. */
function Goodbye({ table, refresh }: { table: TableView; refresh: () => Promise<void> }) {
  const t = useTranslations("Tables");
  const problem = useTranslations("Problems");
  const router = useRouter();
  const [asked, setAsked] = useState(false);
  const { busy, failed, run } = useTask();
  const kind = table.isHost ? "close" : "leave";
  if (!asked) {
    return (
      <button className={`${link} justify-self-start text-sm`} onClick={() => setAsked(true)}>
        {t(`${kind}.ask`)}
      </button>
    );
  }
  return (
    <div className={`${notice} grid gap-3`}>
      <p className="mb-0">{t(`${kind}.what`)}</p>
      {failed && (
        <p role="alert" className={errorText}>
          {problem(failed)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          className={buttonQuiet}
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (table.isHost) {
                await call(`/api/tables/${table.id}`, "DELETE");
                router.push(ROUTES.tables);
              } else {
                await call(`/api/tables/${table.id}/seat`, "DELETE");
                setAsked(false);
                await refresh();
              }
            })
          }
        >
          {t(`${kind}.yes`)}
        </button>
        <button className={link} onClick={() => setAsked(false)}>
          {t("keep")}
        </button>
      </div>
    </div>
  );
}

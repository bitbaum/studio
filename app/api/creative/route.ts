import { ChainExhaustedError, complete, createHealthTracker, type Env } from "@bitbaum/ai-kit";
import { byokChain } from "@bitbaum/ai-kit/byok";
import { NextResponse } from "next/server";
import { freeLinks } from "@/lib/ai";
import { getSession } from "@/lib/auth/session";
import { creativeBriefSchema, creativeSystemPrompt, readCreativeDraft } from "@/lib/creative/brief";
import { limits, tooMany } from "@/lib/limits";
import { loadOwnModel } from "@/lib/own-model";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

const creativeHealth = createHealthTracker();

function parseJsonLoose(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function clientKey(request: Request, userId: string | undefined): string {
  if (userId) return `creative:${userId}`;
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  return `creative:ip:${forwarded}`;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid creative brief." }, { status: 400 });
  }

  const parsed = creativeBriefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Describe a feeling and choose a form.", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const session = await getSession().catch(() => null);
  const limited = limits.ai.check(clientKey(request, session?.user?.id));
  if (!limited.allowed) return tooMany(limited);

  const own = session?.user?.id ? await loadOwnModel(session.user.id).catch(() => null) : null;
  let chain;
  let env: Env = process.env;
  let extraHeaders: Record<string, string> | undefined;
  if (own) {
    ({ chain, env, extraHeaders } = byokChain(own, { url: SITE.url, title: SITE.title }));
  } else {
    chain = freeLinks(process.env);
    if (chain.length === 0) {
      return NextResponse.json(
        { error: "No AI model is configured yet. Sign in and add your own key in Account." },
        { status: 503 },
      );
    }
  }

  try {
    const result = await complete({
      chain,
      env,
      extraHeaders,
      health: own ? undefined : creativeHealth,
      messages: [
        { role: "system", content: creativeSystemPrompt(parsed.data.form) },
        { role: "user", content: JSON.stringify(parsed.data) },
      ],
      maxTokens: 2000,
      temperature: 0.85,
      timeoutMs: 45_000,
      signal: request.signal,
    });
    const draft = readCreativeDraft(parseJsonLoose(result.text), parsed.data.form);
    if (!draft) {
      return NextResponse.json(
        { error: "The draft could not be parsed cleanly. Try again." },
        { status: 503 },
      );
    }
    return NextResponse.json({ data: draft, ownModel: own !== null });
  } catch (error) {
    if (error instanceof ChainExhaustedError) {
      return NextResponse.json(
        { error: "The creative provider is busy right now. Try again shortly." },
        { status: 503 },
      );
    }
    throw error;
  }
}

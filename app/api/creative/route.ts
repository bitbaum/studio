import { NextResponse } from "next/server";
import { creativeBriefSchema, creativeSystemPrompt, readCreativeDraft } from "@/lib/creative/brief";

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

  const apiKey = request.headers.get("x-studio-api-key") || process.env.STUDIO_LLM_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Configure STUDIO_LLM_API_KEY (or supply an API key) to generate drafts." },
      { status: 503 },
    );
  }

  const baseUrl = (process.env.STUDIO_LLM_BASE_URL || "https://openrouter.ai/api/v1").replace(
    /\/+$/,
    "",
  );
  const model = process.env.STUDIO_LLM_MODEL || "openrouter/free";

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.85,
      max_tokens: 2400,
      messages: [
        { role: "system", content: creativeSystemPrompt(parsed.data.form) },
        { role: "user", content: JSON.stringify(parsed.data) },
      ],
    }),
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: "The creative provider could not complete this draft. Try again." },
      { status: 503 },
    );
  }

  const payload = (await res.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string } }>;
  } | null;
  const content = payload?.choices?.[0]?.message?.content ?? "";
  const draft = readCreativeDraft(parseJsonLoose(content), parsed.data.form);
  if (!draft) {
    return NextResponse.json(
      { error: "The draft could not be parsed cleanly. Try again." },
      { status: 503 },
    );
  }

  return NextResponse.json({ data: draft });
}

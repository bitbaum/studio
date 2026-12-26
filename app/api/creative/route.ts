import { ChainExhaustedError, complete } from "@bitbaum/ai-kit";
import { servedBy } from "@/lib/ai";
import { getSession } from "@/lib/auth/session";
import { creativeBriefSchema, creativeSystemPrompt, readCreativeDraft } from "@/lib/creative/brief";
import { limits, tooMany } from "@/lib/limits";
import { loadOwnModel } from "@/lib/own-model";
import { addressKey, refuse } from "@/lib/tables/http";

/** POST /api/creative: a brief in, one draft out. Refusals are codes; the page has the words. */
export const dynamic = "force-dynamic";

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
  const parsed = creativeBriefSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse("bad_request", 400);

  const userId = (await getSession().catch(() => null))?.user.id;
  const limited = limits.ai.check(`creative:${userId ?? addressKey(request)}`);
  if (!limited.allowed) return tooMany(limited);

  const own = userId ? await loadOwnModel(userId).catch(() => null) : null;
  const served = servedBy(process.env, own);
  if (!served) return refuse("not_configured", 503);

  try {
    const result = await complete({
      ...served,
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
    if (!draft) return refuse("unreadable", 503);
    return Response.json({ data: draft, ownModel: own !== null });
  } catch (error) {
    if (error instanceof ChainExhaustedError) return refuse("busy", 503);
    throw error;
  }
}

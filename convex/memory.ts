// Returning users. Each persona keeps a Supermemory namespace per site, so the
// next stampede on the same host arrives remembering the last visit.
import { Supermemory } from "supermemory";

function namespace(host: string, personaId: string): string {
  return `stampede_${host.replace(/[^a-z0-9]+/gi, "_")}_${personaId}`.toLowerCase().slice(0, 120);
}

function client(): Supermemory | null {
  const apiKey = process.env.SUPERMEMORY_API_KEY;
  return apiKey ? new Supermemory({ apiKey }) : null;
}

export async function recall(host: string, personaId: string): Promise<string | null> {
  const sm = client();
  if (!sm) return null;
  try {
    const { results } = await sm.search(namespace(host, personaId), {
      query: "What happened on my last visit to this site, and what went wrong?",
      limit: 2,
    });
    const lines = results
      .map((r) => r.memory ?? r.chunk)
      .filter((x): x is string => Boolean(x) && !/Error:|402|rate limit/i.test(x!));
    return lines.length ? lines.join(" ").slice(0, 280) : null;
  } catch {
    return null;
  }
}

export async function remember(host: string, personaId: string, content: string): Promise<void> {
  const sm = client();
  if (!sm) return;
  try {
    await sm.add(namespace(host, personaId), { content, dreaming: "instant" });
  } catch {
    // Memory is a bonus; a failed write must not fail the visit.
  }
}

// One door to Claude. Uses ANTHROPIC_API_KEY when it is set, otherwise the
// Convex AI Gateway (paid Convex plans), so the app runs with either.
import Anthropic from "@anthropic-ai/sdk";
import { getServiceToken } from "convex/server";

export type Tier = "fast" | "smart";

const DIRECT = { fast: "claude-haiku-5-5", smart: "claude-sonnet-5-5" } as const;
const GATEWAY = { fast: "anthropic/claude-haiku-5.5", smart: "anthropic/claude-sonnet-5.5" } as const;

async function client(): Promise<{ anthropic: Anthropic; model: Record<Tier, string> }> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (key) return { anthropic: new Anthropic({ apiKey: key }), model: DIRECT };
  const token = await getServiceToken("ai-gateway");
  return {
    anthropic: new Anthropic({ apiKey: token, baseURL: "https://ai-gateway.convex.dev" }),
    model: GATEWAY,
  };
}

type Content = Anthropic.Messages.ContentBlockParam[];

export async function ask(opts: {
  tier: Tier;
  system: string;
  content: Content | string;
  maxTokens?: number;
}): Promise<string> {
  const { anthropic, model } = await client();
  const res = await anthropic.messages.create({
    model: model[opts.tier],
    max_tokens: opts.maxTokens ?? 600,
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
  });
  return res.content
    .filter((b): b is Anthropic.Messages.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
}

// Structured replies use the API's JSON-schema output format, so the model
// always returns an object matching the schema instead of free text.
type Schema = { [key: string]: unknown };

// Structured outputs need every object closed to extra keys.
function closed(schema: Schema): Schema {
  const out: Schema = { ...schema };
  if (out.type === "object") {
    out.additionalProperties = false;
    const props = (out.properties ?? {}) as Record<string, Schema>;
    out.properties = Object.fromEntries(Object.entries(props).map(([k, v]) => [k, closed(v)]));
  }
  if (out.type === "array" && out.items) out.items = closed(out.items as Schema);
  return out;
}

export async function askJson<T>(
  opts: Parameters<typeof ask>[0] & { schema: Schema },
  parse: (raw: unknown) => T,
): Promise<T> {
  const { anthropic, model } = await client();
  const res = await anthropic.messages.create({
    model: model[opts.tier],
    max_tokens: opts.maxTokens ?? 600,
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
    output_config: { format: { type: "json_schema", schema: closed(opts.schema) } },
  });
  if (res.stop_reason === "max_tokens") throw new Error("model ran out of tokens before finishing its reply");
  const text = res.content
    .filter((b): b is Anthropic.Messages.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  return parse(JSON.parse(text));
}

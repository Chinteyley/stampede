"use node";
// The launch-readiness verdict: what broke, for whom, and what to fix first.
import { v, type Infer } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { askJson } from "./llm";
import { personaById } from "./personas";
import type { verdict as verdictValidator } from "./schema";

type Verdict = Infer<typeof verdictValidator>;
const SEVERITIES = new Set(["blocker", "major", "minor"]);

function parseVerdict(raw: unknown): Verdict {
  const o = raw as Partial<Verdict>;
  if (typeof o.headline !== "string" || !Array.isArray(o.issues)) throw new Error("bad verdict");
  return {
    headline: o.headline.slice(0, 140),
    score: Math.max(0, Math.min(100, Math.round(Number(o.score) || 0))),
    issues: o.issues
      .filter((i) => i && typeof i.title === "string" && SEVERITIES.has(i.severity))
      .slice(0, 6)
      .map((i) => ({
        title: i.title.slice(0, 120),
        severity: i.severity,
        who: Array.isArray(i.who) ? i.who.map(String).slice(0, 8) : [],
        evidence: String(i.evidence ?? "").slice(0, 300),
        fix: String(i.fix ?? "").slice(0, 300),
      })),
  };
}

export const write = internalAction({
  args: { runId: v.id("runs") },
  handler: async (ctx, { runId }) => {
    const { run, crowd } = await ctx.runQuery(internal.runs.load, { runId });
    const visits = await Promise.all(
      crowd.map(async (c) => {
        const { events } = await ctx.runQuery(internal.runs.loadUser, { crowdId: c._id });
        const p = personaById(c.personaId);
        const steps = events
          .sort((a, b) => a._creationTime - b._creationTime)
          .map((e) => `  ${e.kind}: ${e.text}`)
          .join("\n");
        return `${p.name} (${p.tagline}) — task: ${c.task}\n  result: ${c.status}. ${c.outcome ?? ""}\n${steps}`;
      }),
    );
    try {
      const verdict = await askJson(
        {
          tier: "smart",
          maxTokens: 1500,
          schema: {
            type: "object",
            properties: {
              headline: { type: "string", description: "Under 12 words, lead with the number, e.g. '3 of 5 users quit at checkout'" },
              score: { type: "number", description: "Launch readiness 0-100" },
              issues: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    severity: { type: "string", enum: ["blocker", "major", "minor"] },
                    who: { type: "array", items: { type: "string" }, description: "Persona names" },
                    evidence: { type: "string", description: "What the session logs show" },
                    fix: { type: "string", description: "One concrete fix" },
                  },
                  required: ["title", "severity", "who", "evidence", "fix"],
                },
              },
            },
            required: ["headline", "score", "issues"],
          },
          system:
            "You are a senior UX researcher summarizing a usability test with synthetic users. Be concrete and evidence-based: only report problems the session logs show. Rank by impact on the site's main goal.",
          content: [
            `Site: ${run.url}`,
            `Main goal: ${run.goal ?? "unknown"}`,
            `Sessions:\n${visits.join("\n\n")}`,
          ].join("\n\n"),
        },
        parseVerdict,
      );
      await ctx.runMutation(internal.runs.finish, { runId, verdict });
    } catch (err) {
      await ctx.runMutation(internal.runs.fail, { runId, error: `verdict: ${String(err).slice(0, 300)}` });
    }
  },
});

"use node";
// Step 1 of a run: Firecrawl maps the site and reads the landing page, then
// Claude turns that into one goal for the site and a task per persona.
import { v } from "convex/values";
import Firecrawl from "@mendable/firecrawl-js";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { askJson } from "./llm";
import { PERSONAS } from "./personas";

type Plan = { siteSummary: string; goal: string; tasks: { personaId: string; task: string }[] };

function parsePlan(raw: unknown, allowed: Set<string>): Plan {
  const o = raw as Partial<Plan>;
  if (typeof o.siteSummary !== "string" || typeof o.goal !== "string" || !Array.isArray(o.tasks)) {
    throw new Error("planner returned an unexpected shape");
  }
  const tasks = o.tasks
    .filter((t) => t && allowed.has(t.personaId) && typeof t.task === "string")
    .map((t) => ({ personaId: t.personaId, task: t.task.slice(0, 280) }));
  return { siteSummary: o.siteSummary.slice(0, 400), goal: o.goal.slice(0, 200), tasks };
}

export const map = internalAction({
  args: { runId: v.id("runs"), crowdSize: v.number() },
  handler: async (ctx, { runId, crowdSize }) => {
    const { run } = await ctx.runQuery(internal.runs.load, { runId });
    try {
      let routes: string[] = [run.url];
      let landing = "";
      const key = process.env.FIRECRAWL_API_KEY;
      if (key) {
        const firecrawl = new Firecrawl({ apiKey: key });
        const [siteMap, page] = await Promise.all([
          firecrawl.map(run.url, { limit: 40, sitemap: "include" }),
          firecrawl.scrape(run.url, { formats: ["markdown"], onlyMainContent: false }),
        ]);
        routes = [...new Set([run.url, ...siteMap.links.map((l) => l.url)])].slice(0, 40);
        landing = (page.markdown ?? "").slice(0, 6000);
      }

      const crowd = PERSONAS.slice(0, crowdSize);
      const plan = await askJson(
        {
          tier: "smart",
          maxTokens: 6000,
          schema: {
            type: "object",
            properties: {
              siteSummary: { type: "string", description: "One sentence" },
              goal: { type: "string", description: "The main thing a visitor should be able to do, short" },
              tasks: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    personaId: { type: "string" },
                    task: { type: "string", description: "First person, under 25 words" },
                  },
                  required: ["personaId", "task"],
                },
              },
            },
            required: ["siteSummary", "goal", "tasks"],
          },
          system:
            "You plan a usability test. Given a website's landing page and its routes, decide the single most important thing a new visitor should be able to do there (buy, sign up, book, find pricing...). Then give each persona a concrete task toward that goal, phrased as what they want, never how to do it.",
          content: [
            `URL: ${run.url}`,
            run.brief ? `The owner's brief: ${run.brief}` : "",
            `Routes:\n${routes.join("\n")}`,
            `Landing page markdown:\n${landing || "(not available, infer from the URL)"}`,
            `Personas:\n${crowd.map((p) => `- ${p.id}: ${p.name}, ${p.age}, ${p.tagline}. ${p.style}`).join("\n")}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
        (raw) => parsePlan(raw, new Set(crowd.map((p) => p.id))),
      );
      if (plan.tasks.length === 0) throw new Error("planner gave the crowd nothing to do");
      await ctx.runMutation(internal.runs.mapped, { runId, routes, ...plan });
    } catch (err) {
      await ctx.runMutation(internal.runs.fail, { runId, error: String(err).slice(0, 500) });
    }
  },
});

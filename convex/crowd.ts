"use node";
// One synthetic user's visit. Opens a real cloud browser (Anchor, or Firecrawl
// as fallback), then loops:
// look at the page, ask Claude what this persona would do next, do it, and log
// what happened so the war room updates live. Ends when they finish, give up,
// or run out of patience.
import { v } from "convex/values";
import type { FunctionArgs } from "convex/server";
import { chromium, type Browser, type Page } from "playwright-core";
import { internalAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { askJson } from "./llm";
import { personaById, type Persona } from "./personas";
import { recall, remember } from "./memory";
import { openBrowser, type CloudBrowser } from "./browsers";

const MAX_STEPS = 20;
const BUDGET_MS = 6 * 60 * 1000;

type Control = { id: number; tag: string; type: string; name: string; inView: boolean };
type Observation = { url: string; title: string; text: string; controls: Control[] };

type Move = {
  thought: string;
  action: "click" | "type" | "select" | "scroll" | "back" | "wait" | "done" | "quit";
  id?: number;
  text?: string;
  submit?: boolean;
  frustration: number;
  outcome?: string;
};

type UserPatch = Omit<FunctionArgs<typeof internal.runs.patchUser>, "crowdId">;
type EventKind = FunctionArgs<typeof internal.runs.log>["kind"];

const MOVE_SCHEMA = {
  type: "object",
  properties: {
    thought: { type: "string", description: "What you think right now, first person, under 18 words" },
    action: { type: "string", enum: ["click", "type", "select", "scroll", "back", "wait", "done", "quit"] },
    id: { type: "number", description: "Control number, for click, type and select" },
    text: { type: "string", description: "What to type, or the option to select" },
    submit: { type: "boolean", description: "Press Enter after typing" },
    frustration: { type: "number", description: "0 calm to 100 furious" },
    outcome: { type: "string", description: "One sentence, only with done or quit" },
  },
  required: ["thought", "action", "frustration"],
};

const ACTIONS = new Set(["click", "type", "select", "scroll", "back", "wait", "done", "quit"]);

function parseMove(raw: unknown): Move {
  const o = raw as Partial<Move>;
  if (typeof o.thought !== "string" || typeof o.action !== "string" || !ACTIONS.has(o.action)) {
    throw new Error("bad move");
  }
  return {
    thought: o.thought.slice(0, 160),
    action: o.action,
    id: typeof o.id === "number" ? o.id : undefined,
    text: typeof o.text === "string" ? o.text.slice(0, 400) : undefined,
    submit: o.submit === true,
    frustration: Math.max(0, Math.min(100, Number(o.frustration) || 0)),
    outcome: typeof o.outcome === "string" ? o.outcome.slice(0, 300) : undefined,
  };
}

// Runs in the page. Numbers every visible control so the model can point at
// one, and reports both its visible label and its accessible name.
function observe(sees: Persona["sees"]): Observation {
  const sel =
    'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=checkbox],[onclick],summary';
  const controls: Control[] = [];
  let n = 0;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    if (r.width < 2 || r.height < 2 || st.visibility === "hidden" || st.display === "none") continue;
    if (r.top > innerHeight * 3) continue;
    n += 1;
    el.setAttribute("data-stampede", String(n));
    const labelledBy = el.getAttribute("aria-labelledby");
    const forLabel = (el as HTMLInputElement).labels?.[0] ?? el.closest("label");
    const imgAlt = el.querySelector("img")?.getAttribute("alt") ?? "";
    const accessible = (
      el.getAttribute("aria-label") ||
      (labelledBy ? document.getElementById(labelledBy)?.textContent : "") ||
      forLabel?.textContent ||
      el.innerText ||
      imgAlt ||
      el.getAttribute("title") ||
      ""
    ).trim();
    const input = el as HTMLInputElement;
    const labelText = forLabel?.textContent?.replace(input.value ?? "", "") ?? "";
    const visible = (
      labelText ||
      el.innerText ||
      (input.type !== "password" ? input.value : "") ||
      input.placeholder ||
      imgAlt ||
      el.getAttribute("aria-label") ||
      ""
    ).trim();
    const name = (sees === "a11y" ? accessible || "(unlabeled)" : visible || accessible || "(icon)")
      .replace(/\s+/g, " ")
      .slice(0, 80);
    controls.push({
      id: n,
      tag: el.tagName.toLowerCase(),
      type: input.type || el.getAttribute("role") || "",
      name,
      inView: r.top < innerHeight && r.bottom > 0,
    });
    if (controls.length >= 70) break;
  }
  const text = (document.body?.innerText ?? "").replace(/\n{2,}/g, "\n").slice(0, 1800);
  return { url: location.href, title: document.title, text, controls };
}

function fingerprint(o: Observation): string {
  return `${o.url}|${o.text.length}|${o.controls.length}|${o.text.slice(0, 200)}`;
}

// Screenshots the page and stores it as the user's latest frame. The bytes go
// to `keep` so the next step's model call can reuse them instead of capturing again.
async function snap(
  ctx: ActionCtx,
  page: Page,
  crowdId: Id<"crowd">,
  keep: (buf: Buffer) => void,
): Promise<Id<"_storage"> | undefined> {
  try {
    const buf = await page.screenshot({ type: "jpeg", quality: 55, timeout: 5000 });
    keep(buf);
    const shot = await ctx.storage.store(new Blob([new Uint8Array(buf)], { type: "image/jpeg" }));
    await ctx.runMutation(internal.runs.patchUser, { crowdId, lastShot: shot });
    return shot;
  } catch {
    return undefined;
  }
}

const MAX_WAITS = 20;

export const visit = internalAction({
  args: { crowdId: v.id("crowd"), waits: v.optional(v.number()) },
  handler: async (ctx, { crowdId, waits = 0 }) => {
    const { user, run } = await ctx.runQuery(internal.runs.loadUser, { crowdId });
    const persona = personaById(user.personaId);
    const patch = (p: UserPatch) => ctx.runMutation(internal.runs.patchUser, { crowdId, ...p });

    // Browser providers cap concurrent sessions and creations per minute, so
    // a user who can't get a browser waits in line and tries again shortly.
    let cloud: CloudBrowser;
    try {
      cloud = await openBrowser(persona);
    } catch (err) {
      if (waits < MAX_WAITS) {
        await patch({ status: "waiting", thought: "Waiting in line for a free browser…" });
        await ctx.scheduler.runAfter(15000 + Math.floor(Math.random() * 10000), internal.crowd.visit, {
          crowdId,
          waits: waits + 1,
        });
        return;
      }
      await patch({ status: "error", outcome: "Never got a browser; every provider was at capacity." });
      await ctx.runMutation(internal.runs.userLeft, { crowdId });
      void err;
      return;
    }

    let frustration = 0;
    let frame: Buffer | null = null;
    const keep = (buf: Buffer) => {
      frame = buf;
    };
    const log = (kind: EventKind, text: string, extra: { url?: string; shot?: Id<"_storage"> } = {}) =>
      ctx.runMutation(internal.runs.log, { crowdId, kind, text, frustration, ...extra });

    const started = Date.now();
    let browser: Browser | undefined;
    let finalStatus: "quit" | "succeeded" | "error" = "quit";
    let outcome = "";
    const history: string[] = [];

    try {
      await patch({ status: "booting" });
      const memory = await recall(run.host, persona.id);
      if (memory) {
        await patch({ memory });
        await log("memory", `Remembers: ${memory}`);
      }

      await patch({ sessionId: `${cloud.provider}:${cloud.sessionId}`, liveViewUrl: cloud.liveViewUrl });

      browser = await chromium.connectOverCDP(cloud.cdpUrl);
      const context = browser.contexts()[0];
      const page = context.pages()[0] ?? (await context.newPage());
      await page.setViewportSize(persona.viewport).catch(() => {});
      if (persona.locale !== "en-US") await page.setExtraHTTPHeaders({ "Accept-Language": persona.locale });

      // Real breakage the persona can't see but we can: JS errors and 5xx.
      const crashes: string[] = [];
      page.on("pageerror", (e) => crashes.push(`JavaScript error: ${e.message.slice(0, 140)}`));
      page.on("response", (r) => {
        if (r.status() >= 500) crashes.push(`Server error ${r.status()} on ${new URL(r.url()).pathname}`);
      });

      await page.goto(run.url, { waitUntil: "domcontentloaded", timeout: 30000 });
      await page.waitForTimeout(1200);
      await patch({ status: "browsing", currentUrl: page.url() });
      await log("arrive", `Arrived. ${user.task}`, { url: page.url(), shot: await snap(ctx, page, crowdId, keep) });

      let fails = 0;
      let lastClick = null as { id: number; count: number } | null;

      for (let step = 1; step <= MAX_STEPS; step++) {
        if (Date.now() - started > BUDGET_MS) {
          outcome = "Ran out of time before finishing.";
          break;
        }
        const before = await page.evaluate(observe, persona.sees);
        const shot = persona.sees === "screen" ? (frame ?? (await page.screenshot({ type: "jpeg", quality: 50 }))) : null;

        const move = await askJson(
          {
            tier: "fast",
            maxTokens: 2000,
            schema: MOVE_SCHEMA,
            system: [
              `You are ${persona.name}, ${persona.age}. ${persona.tagline}. ${persona.style}`,
              `You are using a real website. Stay in character. Think aloud in first person like a usability-test participant: short, honest, specific.`,
              `You give up after about ${persona.patience} things go wrong. When something fails or confuses you, say so and raise frustration.`,
              persona.sees === "a11y"
                ? "You cannot see the screen. You only get each control's accessible name. '(unlabeled)' means your screen reader announces nothing useful."
                : "You see a screenshot and a numbered list of controls.",
              `This is a usability test: invent realistic personal details in your own style and use any test card number the site suggests. Never stop just because the details are made up.`,
              `To fill a field, use "type" with its id directly; you don't need to click it first.`,
              `Use "done" only when your task is fully complete and the site confirms it (for a purchase: an order confirmation). Use "quit" when you would really leave.`,
            ].join("\n"),
            content: [
              ...(shot
                ? [{ type: "image" as const, source: { type: "base64" as const, media_type: "image/jpeg" as const, data: Buffer.from(shot).toString("base64") } }]
                : []),
              {
                type: "text" as const,
                text: [
                  `Your task: ${user.task}`,
                  user.memory ? `You've been here before. You remember: ${user.memory}` : "",
                  `Step ${step} of at most ${MAX_STEPS}. Things gone wrong so far: ${fails}.`,
                  history.length ? `What you did so far:\n${history.slice(-6).join("\n")}` : "",
                  `Page: ${before.title} (${before.url})`,
                  `Page text:\n${before.text.slice(0, 1200)}`,
                  `Controls:\n${before.controls.map((c) => `[${c.id}] ${c.tag}${c.type ? `:${c.type}` : ""} "${c.name}"${c.inView ? "" : " (below the fold)"}`).join("\n")}`,
                ]
                  .filter(Boolean)
                  .join("\n\n"),
              },
            ],
          },
          parseMove,
        );
        frustration = move.frustration;
        await patch({ thought: move.thought, frustration, steps: step });

        if (move.action === "done" || move.action === "quit") {
          outcome = move.outcome ?? move.thought;
          finalStatus = move.action === "done" ? "succeeded" : "quit";
          await log(move.action === "done" ? "success" : "quit", `${move.thought} ${outcome !== move.thought ? outcome : ""}`.trim(), {
            url: page.url(),
            shot: await snap(ctx, page, crowdId, keep),
          });
          break;
        }

        const target = move.id ? page.locator(`[data-stampede="${move.id}"]`).first() : null;
        const label = move.id ? before.controls.find((c) => c.id === move.id)?.name ?? `#${move.id}` : "";
        let did = "";
        let failed = false;
        crashes.length = 0;
        try {
          switch (move.action) {
            case "click":
              if (!target) throw new Error("no target");
              await target.click({ timeout: 4000 });
              did = `Clicked "${label}"`;
              break;
            case "type":
              if (!target) throw new Error("no target");
              await target.fill(move.text ?? "", { timeout: 4000 });
              if (move.submit) await target.press("Enter");
              did = `Typed "${(move.text ?? "").slice(0, 40)}" into "${label}"`;
              break;
            case "select":
              if (!target) throw new Error("no target");
              await target.selectOption({ label: move.text ?? "" }, { timeout: 4000 });
              did = `Picked "${move.text}" in "${label}"`;
              break;
            case "scroll":
              await page.mouse.wheel(0, 650);
              did = "Scrolled down";
              break;
            case "back":
              await page.goBack({ timeout: 8000 });
              did = "Went back";
              break;
            case "wait":
              await page.waitForTimeout(2500);
              did = "Waited";
              break;
          }
          await page.waitForLoadState("domcontentloaded", { timeout: 6000 }).catch(() => {});
          await page.waitForTimeout(1100);
        } catch (err) {
          failed = true;
          did = `Tried to ${move.action} "${label}" but it didn't respond`;
          void err;
        }

        const after = await page.evaluate(observe, persona.sees).catch(() => before);
        const changed = fingerprint(after) !== fingerprint(before);
        const focusOnly = ["input", "textarea", "select"].includes(before.controls.find((c) => c.id === move.id)?.tag ?? "");
        if (move.action === "click" && !failed && !changed && !focusOnly) {
          const id = move.id ?? -1;
          lastClick = { id, count: lastClick?.id === id ? lastClick.count + 1 : 1 };
          did += " — nothing happened";
        } else {
          lastClick = null;
        }
        history.push(`${step}. "${move.thought}" → ${did}`);
        await patch({ currentUrl: page.url() });
        const stepShot = await snap(ctx, page, crowdId, keep);

        if (crashes.length) {
          fails += 1;
          await log("crash", crashes[0], { url: page.url(), shot: stepShot });
        } else if (lastClick && lastClick.count >= 3) {
          fails += 1;
          await log("rage", `Rage-clicked "${label}" ${lastClick.count} times. ${move.thought}`, { url: page.url(), shot: stepShot });
        } else if (failed || (move.action === "click" && !changed && !focusOnly)) {
          fails += 1;
          await patch({ status: "stuck" });
          await log("stuck", `${move.thought} (${did})`, { url: page.url(), shot: stepShot });
        } else {
          await patch({ status: "browsing" });
          await log("action", `${move.thought} (${did})`, { url: page.url(), shot: stepShot });
        }

        if (fails > persona.patience + 1) {
          outcome = `Gave up after ${fails} things went wrong. Last: ${did}.`;
          await log("quit", outcome, { url: page.url() });
          break;
        }
      }
      if (!outcome) outcome = "Wandered without finishing.";
    } catch (err) {
      finalStatus = "error";
      outcome = `Couldn't finish the visit: ${String(err).slice(0, 200)}`;
    } finally {
      await browser?.close().catch(() => {});
      await cloud.close().catch(() => {});
    }

    await patch({ status: finalStatus, outcome, frustration });
    // Only real visits become memories; infrastructure failures aren't experiences.
    if (finalStatus !== "error") {
      await remember(run.host, persona.id, `Last visit I tried: ${user.task} What happened: ${outcome}`);
    }
    await ctx.runMutation(internal.runs.userLeft, { crowdId });
  },
});

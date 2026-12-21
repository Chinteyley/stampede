// The iMessage front door. Any message with a URL starts a stampede on it;
// the verdict comes back to the same conversation when the crowd is done.
import { ConvexError, v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { photon } from "./photon";

const URLISH = /\b((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?)/i;

function siteUrl() {
  return process.env.SITE_URL ?? "https://stampede-sooty.vercel.app";
}

async function say(ctx: Parameters<typeof photon.sendMessage>[0], spaceId: string, text: string, turnId?: string) {
  await photon.sendMessage(ctx, { spaceId, turnId, content: { type: "text", format: "plain", text } });
}

export const respond = internalAction({
  args: { spaceId: v.string(), turnId: v.string(), messages: v.array(v.any()), carried: v.array(v.any()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await photon.markMessageRead(ctx, args);
    const text = args.messages
      .map((m: { content?: { type?: string; text?: string } }) => (m.content?.type === "text" ? m.content.text ?? "" : ""))
      .join(" ");
    const match = text.match(URLISH);
    if (!match) {
      await say(ctx, args.spaceId, `Send me a link and I'll send a crowd of AI users through it. Try: ${siteUrl().replace(/^https?:\/\//, "")}/shop`, args.turnId);
    } else {
      try {
        const runId: Id<"runs"> = await ctx.runMutation(internal.runs.startFromMessage, {
          url: match[1],
          notifySpace: args.spaceId,
        });
        await say(
          ctx,
          args.spaceId,
          `On it. Sending 5 users through ${match[1]} in real browsers. Watch them live: ${siteUrl()}/run/${runId}`,
          args.turnId,
        );
      } catch (err) {
        const reason = err instanceof ConvexError ? String(err.data) : "something went wrong on our side";
        await say(ctx, args.spaceId, `Couldn't start: ${reason}`, args.turnId);
      }
    }
    await photon.completeTurn(ctx, args);
    return null;
  },
});

export const sendVerdict = internalAction({
  args: { runId: v.id("runs") },
  handler: async (ctx, { runId }) => {
    const { run, crowd } = await ctx.runQuery(internal.runs.load, { runId });
    if (!run.notifySpace || !run.verdict) return;
    const quit = crowd.filter((c) => c.status === "quit").length;
    const top = run.verdict.issues.slice(0, 3).map((i, n) => `${n + 1}. ${i.title} (${i.who.join(", ")})`);
    await say(
      ctx,
      run.notifySpace,
      [
        `Stampede on ${run.host}: ${run.verdict.headline}`,
        `Launch readiness ${run.verdict.score}/100 · ${quit} of ${crowd.length} quit`,
        ...top,
        `Exit interviews + replays: ${siteUrl()}/run/${runId}`,
      ].join("\n"),
    );
  },
});

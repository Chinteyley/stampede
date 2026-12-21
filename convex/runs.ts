import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { eventKind, interviewStatus, userStatus, verdict } from "./schema";
import { PERSONAS } from "./personas";

const MAX_RUNS_PER_HOUR = 20;
const MAX_ACTIVE_RUNS = 2;
const DEFAULT_CROWD = 5;

function normalizeUrl(raw: string): URL {
  const withScheme = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
  const url = new URL(withScheme);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new ConvexError("Only http(s) URLs");
  const h = url.hostname;
  if (h === "localhost" || /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h) || h.endsWith(".internal")) {
    throw new ConvexError("Stampede only visits public sites");
  }
  return url;
}

async function createRun(
  ctx: MutationCtx,
  args: { url: string; brief?: string; crowdSize?: number; notifySpace?: string },
): Promise<Id<"runs">> {
  const url = normalizeUrl(args.url);
  // Browser providers cap concurrent sessions, so only a couple of crowds run at once.
  const recent = await ctx.db.query("runs").order("desc").take(MAX_RUNS_PER_HOUR);
  const hourAgo = Date.now() - 60 * 60 * 1000;
  const stale = Date.now() - 20 * 60 * 1000;
  const active = recent.filter((r) => (r.status === "mapping" || r.status === "stampeding") && r.startedAt > stale);
  if (active.length >= MAX_ACTIVE_RUNS) {
    throw new ConvexError("A crowd is already running. Watch it live or try again in a few minutes.");
  }
  if (recent.length === MAX_RUNS_PER_HOUR && recent.every((r) => r.startedAt > hourAgo)) {
    throw new ConvexError("The crowd needs a breather. Try again later this hour.");
  }
  const identity = await ctx.auth.getUserIdentity();
  const runId = await ctx.db.insert("runs", {
    url: url.toString(),
    host: url.hostname,
    brief: args.brief?.slice(0, 600),
    status: "mapping",
    routes: [],
    startedAt: Date.now(),
    notifySpace: args.notifySpace,
    ownerId: identity?.subject,
  });
  const size = Math.max(1, Math.min(PERSONAS.length, args.crowdSize ?? DEFAULT_CROWD));
  await ctx.scheduler.runAfter(0, internal.mapper.map, { runId, crowdSize: size });
  return runId;
}

export const start = mutation({
  args: { url: v.string(), brief: v.optional(v.string()), crowdSize: v.optional(v.number()) },
  handler: (ctx, args) => createRun(ctx, args),
});

export const startFromMessage = internalMutation({
  args: { url: v.string(), notifySpace: v.string() },
  handler: (ctx, args) => createRun(ctx, args),
});

export type RunView = {
  run: Doc<"runs">;
  crowd: (Doc<"crowd"> & { shotUrl: string | null; videoUrl: string | null })[];
  events: (Doc<"events"> & { shotUrl: string | null })[];
};

export const get = query({
  // A plain string, so a mistyped or stale link renders "no such stampede" instead of throwing.
  args: { runId: v.string() },
  handler: async (ctx, args): Promise<RunView | null> => {
    const runId = ctx.db.normalizeId("runs", args.runId);
    if (!runId) return null;
    const run = await ctx.db.get("runs", runId);
    if (!run) return null;
    const crowdDocs = await ctx.db.query("crowd").withIndex("by_run", (q) => q.eq("runId", runId)).take(20);
    const crowd = await Promise.all(
      crowdDocs.map(async (c) => ({
        ...c,
        shotUrl: c.lastShot ? await ctx.storage.getUrl(c.lastShot) : null,
        videoUrl: c.interviewVideo ? await ctx.storage.getUrl(c.interviewVideo) : null,
      })),
    );
    const eventDocs = await ctx.db
      .query("events")
      .withIndex("by_run", (q) => q.eq("runId", runId))
      .order("desc")
      .take(200);
    const events = await Promise.all(
      eventDocs.map(async (e) => ({ ...e, shotUrl: e.shot ? await ctx.storage.getUrl(e.shot) : null })),
    );
    return { run, crowd, events };
  },
});

export const recent = query({
  args: {},
  handler: async (ctx) => {
    const runs = await ctx.db.query("runs").order("desc").take(12);
    return runs.map((r) => ({
      _id: r._id,
      host: r.host,
      status: r.status,
      headline: r.verdict?.headline,
      startedAt: r.startedAt,
    }));
  },
});

// ---- internal plumbing used by the mapper, the crowd and the interviewer ----

export const load = internalQuery({
  args: { runId: v.id("runs") },
  handler: async (ctx, { runId }) => {
    const run = await ctx.db.get("runs", runId);
    if (!run) throw new Error("run not found");
    const crowd = await ctx.db.query("crowd").withIndex("by_run", (q) => q.eq("runId", runId)).take(20);
    return { run, crowd };
  },
});

export const loadUser = internalQuery({
  args: { crowdId: v.id("crowd") },
  handler: async (ctx, { crowdId }) => {
    const user = await ctx.db.get("crowd", crowdId);
    if (!user) throw new Error("crowd member not found");
    const run = await ctx.db.get("runs", user.runId);
    if (!run) throw new Error("run not found");
    const events = await ctx.db
      .query("events")
      .withIndex("by_crowd", (q) => q.eq("crowdId", crowdId))
      .take(100);
    return { user, run, events };
  },
});

export const mapped = internalMutation({
  args: {
    runId: v.id("runs"),
    routes: v.array(v.string()),
    siteSummary: v.string(),
    goal: v.string(),
    tasks: v.array(v.object({ personaId: v.string(), task: v.string() })),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch("runs", args.runId, {
      routes: args.routes,
      siteSummary: args.siteSummary,
      goal: args.goal,
      status: "stampeding",
    });
    const ids: Id<"crowd">[] = [];
    for (const t of args.tasks) {
      ids.push(
        await ctx.db.insert("crowd", {
          runId: args.runId,
          personaId: t.personaId,
          task: t.task,
          status: "waiting",
          frustration: 0,
          steps: 0,
        }),
      );
    }
    // Stagger arrivals slightly so the war room fills like a real crowd.
    ids.forEach((crowdId, i) => {
      void ctx.scheduler.runAfter(i * 700, internal.crowd.visit, { crowdId });
    });
  },
});

export const fail = internalMutation({
  args: { runId: v.id("runs"), error: v.string() },
  handler: async (ctx, { runId, error }) => {
    await ctx.db.patch("runs", runId, { status: "failed", error, finishedAt: Date.now() });
  },
});

export const patchUser = internalMutation({
  args: {
    crowdId: v.id("crowd"),
    status: v.optional(userStatus),
    sessionId: v.optional(v.string()),
    liveViewUrl: v.optional(v.string()),
    currentUrl: v.optional(v.string()),
    thought: v.optional(v.string()),
    frustration: v.optional(v.number()),
    steps: v.optional(v.number()),
    lastShot: v.optional(v.id("_storage")),
    outcome: v.optional(v.string()),
    memory: v.optional(v.string()),
  },
  handler: async (ctx, { crowdId, ...patch }) => {
    const clean = Object.fromEntries(Object.entries(patch).filter(([, val]) => val !== undefined));
    await ctx.db.patch("crowd", crowdId, clean);
  },
});

export const log = internalMutation({
  args: {
    crowdId: v.id("crowd"),
    kind: eventKind,
    text: v.string(),
    url: v.optional(v.string()),
    shot: v.optional(v.id("_storage")),
    frustration: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get("crowd", args.crowdId);
    if (!user) return;
    await ctx.db.insert("events", { ...args, runId: user.runId, personaId: user.personaId });
  },
});

// Called when one user leaves. Queues their interview, and when the whole
// crowd has left, moves the run on to interviews and the verdict.
export const userLeft = internalMutation({
  args: { crowdId: v.id("crowd") },
  handler: async (ctx, { crowdId }) => {
    const user = await ctx.db.get("crowd", crowdId);
    if (!user) return;
    await ctx.db.patch("crowd", crowdId, { interviewStatus: "writing" });
    await ctx.scheduler.runAfter(0, internal.interviews.film, { crowdId });
    const crowd = await ctx.db.query("crowd").withIndex("by_run", (q) => q.eq("runId", user.runId)).take(20);
    const active = crowd.filter((c) => ["waiting", "booting", "browsing", "stuck"].includes(c.status));
    if (active.length === 0) {
      await ctx.db.patch("runs", user.runId, { status: "interviewing" });
      await ctx.scheduler.runAfter(0, internal.verdict.write, { runId: user.runId });
    }
  },
});

export const patchInterview = internalMutation({
  args: {
    crowdId: v.id("crowd"),
    interviewScript: v.optional(v.string()),
    interviewStatus: v.optional(interviewStatus),
    interviewJob: v.optional(v.string()),
    interviewVideo: v.optional(v.id("_storage")),
    interviewError: v.optional(v.string()),
  },
  handler: async (ctx, { crowdId, ...patch }) => {
    const clean = Object.fromEntries(Object.entries(patch).filter(([, val]) => val !== undefined));
    await ctx.db.patch("crowd", crowdId, clean);
  },
});

export const finish = internalMutation({
  args: { runId: v.id("runs"), verdict },
  handler: async (ctx, { runId, verdict }) => {
    await ctx.db.patch("runs", runId, { verdict, status: "done", error: undefined, finishedAt: Date.now() });
    const run = await ctx.db.get("runs", runId);
    if (run?.notifySpace) await ctx.scheduler.runAfter(0, internal.imessage.sendVerdict, { runId });
  },
});

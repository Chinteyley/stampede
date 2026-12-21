import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const runStatus = v.union(
  v.literal("mapping"),
  v.literal("stampeding"),
  v.literal("interviewing"),
  v.literal("done"),
  v.literal("failed"),
);

export const userStatus = v.union(
  v.literal("waiting"),
  v.literal("booting"),
  v.literal("browsing"),
  v.literal("stuck"),
  v.literal("quit"),
  v.literal("succeeded"),
  v.literal("error"),
);

export const eventKind = v.union(
  v.literal("arrive"),
  v.literal("action"),
  v.literal("stuck"),
  v.literal("rage"),
  v.literal("crash"),
  v.literal("quit"),
  v.literal("success"),
  v.literal("memory"),
);

export const verdict = v.object({
  headline: v.string(),
  score: v.number(),
  issues: v.array(
    v.object({
      title: v.string(),
      severity: v.union(v.literal("blocker"), v.literal("major"), v.literal("minor")),
      who: v.array(v.string()),
      evidence: v.string(),
      fix: v.string(),
    }),
  ),
});

export const interviewStatus = v.union(
  v.literal("writing"),
  v.literal("voicing"),
  v.literal("filming"),
  v.literal("ready"),
  v.literal("failed"),
);

export default defineSchema({
  runs: defineTable({
    url: v.string(),
    host: v.string(),
    brief: v.optional(v.string()),
    status: runStatus,
    goal: v.optional(v.string()),
    routes: v.array(v.string()),
    siteSummary: v.optional(v.string()),
    verdict: v.optional(verdict),
    error: v.optional(v.string()),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
    notifySpace: v.optional(v.string()),
    ownerId: v.optional(v.string()),
  }).index("by_host", ["host"]),

  // One synthetic user inside one run.
  crowd: defineTable({
    runId: v.id("runs"),
    personaId: v.string(),
    status: userStatus,
    task: v.string(),
    sessionId: v.optional(v.string()),
    liveViewUrl: v.optional(v.string()),
    currentUrl: v.optional(v.string()),
    thought: v.optional(v.string()),
    frustration: v.number(),
    steps: v.number(),
    lastShot: v.optional(v.id("_storage")),
    outcome: v.optional(v.string()),
    memory: v.optional(v.string()),
    interviewScript: v.optional(v.string()),
    interviewStatus: v.optional(interviewStatus),
    interviewJob: v.optional(v.string()),
    interviewVideo: v.optional(v.id("_storage")),
    interviewError: v.optional(v.string()),
  }).index("by_run", ["runId"]),

  events: defineTable({
    runId: v.id("runs"),
    crowdId: v.id("crowd"),
    personaId: v.string(),
    kind: eventKind,
    text: v.string(),
    url: v.optional(v.string()),
    shot: v.optional(v.id("_storage")),
    frustration: v.number(),
  })
    .index("by_run", ["runId"])
    .index("by_crowd", ["crowdId"]),
});

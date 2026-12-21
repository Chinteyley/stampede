"use node";
// Exit interviews. Claude writes what the persona would say about their visit,
// Hedra voices it (ElevenLabs v3) and films it as a talking portrait
// (OmniHuman 1.5). Each Hedra job is polled by a scheduled step, so no action
// sits waiting on a render.
import { v } from "convex/values";
import { internalAction, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { ask } from "./llm";
import { personaById } from "./personas";

const HEDRA = "https://api.hedra.com/v3";
const POLL_MS = 8000;
const MAX_POLLS = 75;

type Job = {
  status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED" | "FAILED";
  error?: { message?: string } | null;
  outputs?: { status: string; url: string | null; asset_id: string | null }[];
};

function hedraKey(): string {
  const key = process.env.HEDRA_API_KEY;
  if (!key) throw new Error("HEDRA_API_KEY is not set");
  return key;
}

async function hedra<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${HEDRA}${path}`, {
    ...init,
    headers: { Authorization: `Key ${hedraKey()}`, ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...init.headers },
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`Hedra ${path} ${res.status}: ${body.slice(0, 300)}`);
  return JSON.parse(body) as T;
}

async function submit(model: string, input: Record<string, unknown>, idempotencyKey: string): Promise<string> {
  const ack = await hedra<{ job_id: string }>(`/models/${model}`, {
    method: "POST",
    body: JSON.stringify({ input, idempotency_key: idempotencyKey }),
  });
  return ack.job_id;
}

async function uploadPortrait(personaId: string): Promise<string> {
  const site = process.env.SITE_URL;
  if (!site) throw new Error("SITE_URL is not set");
  const img = await fetch(`${site}/personas/${personaId}.jpg`);
  if (!img.ok) throw new Error(`portrait ${personaId} missing (${img.status})`);
  const form = new FormData();
  form.append("file", new Blob([await img.arrayBuffer()], { type: "image/jpeg" }), `${personaId}.jpg`);
  const file = await hedra<{ url: string }>("/files", { method: "POST", body: form });
  return file.url;
}

async function failInterview(ctx: ActionCtx, crowdId: Id<"crowd">, err: unknown) {
  await ctx.runMutation(internal.runs.patchInterview, {
    crowdId,
    interviewStatus: "failed",
    interviewError: String(err).slice(0, 300),
  });
}

export const film = internalAction({
  args: { crowdId: v.id("crowd") },
  handler: async (ctx, { crowdId }) => {
    const { user, run, events } = await ctx.runQuery(internal.runs.loadUser, { crowdId });
    const persona = personaById(user.personaId);
    try {
      const timeline = events
        .sort((a, b) => a._creationTime - b._creationTime)
        .map((e) => `${e.kind}: ${e.text}`)
        .join("\n");
      const script = (
        await ask({
          tier: "smart",
          maxTokens: 2000,
          system: `You are ${persona.name}, ${persona.age}, ${persona.tagline}. You just tried a website for a usability study and the researcher asks: "How did that go?" Answer out loud in character, ${persona.voice}. Two or three short sentences, under 32 words total. Be specific about what you tried, what happened, and how it made you feel. No stage directions, no emoji, no quotes.`,
          content: `Site: ${run.host}\nYour task was: ${user.task}\nOutcome: ${user.outcome ?? "unknown"}\nWhat happened, step by step:\n${timeline}`,
        })
      ).trim();
      await ctx.runMutation(internal.runs.patchInterview, { crowdId, interviewScript: script });

      // Only people who left get filmed; everyone else keeps a transcript.
      if (user.status !== "quit" || !process.env.HEDRA_API_KEY || !persona.voiceId) {
        await ctx.runMutation(internal.runs.patchInterview, { crowdId, interviewStatus: "ready" });
        return;
      }
      const job = await submit(
        "elevenlabs-v3",
        { text: script, voice_id: persona.voiceId, stability: 0.5 },
        `voice-${crowdId}`,
      );
      await ctx.runMutation(internal.runs.patchInterview, { crowdId, interviewStatus: "voicing", interviewJob: job });
      await ctx.scheduler.runAfter(POLL_MS, internal.interviews.poll, { crowdId, job, stage: "voice", polls: 0 });
    } catch (err) {
      await failInterview(ctx, crowdId, err);
    }
  },
});

export const poll = internalAction({
  args: {
    crowdId: v.id("crowd"),
    job: v.string(),
    stage: v.union(v.literal("voice"), v.literal("video")),
    polls: v.number(),
  },
  handler: async (ctx, { crowdId, job, stage, polls }) => {
    try {
      const res = await hedra<Job>(`/jobs/${job}`);
      if (res.status === "FAILED") throw new Error(res.error?.message ?? `${stage} job failed`);
      if (res.status !== "COMPLETED") {
        if (polls >= MAX_POLLS) throw new Error(`${stage} job timed out`);
        await ctx.scheduler.runAfter(POLL_MS, internal.interviews.poll, { crowdId, job, stage, polls: polls + 1 });
        return;
      }
      const out = res.outputs?.find((o) => o.status === "COMPLETED");
      if (!out?.url) throw new Error(`${stage} job finished without output`);

      if (stage === "voice") {
        const { user } = await ctx.runQuery(internal.runs.loadUser, { crowdId });
        const portrait = await uploadPortrait(user.personaId);
        const video = await submit(
          "omnihuman-15",
          {
            start_image: { source: "url", url: portrait },
            audio: { source: "asset", asset_id: out.asset_id },
            resolution: "720p",
          },
          `video-${crowdId}`,
        );
        await ctx.runMutation(internal.runs.patchInterview, { crowdId, interviewStatus: "filming", interviewJob: video });
        await ctx.scheduler.runAfter(POLL_MS, internal.interviews.poll, { crowdId, job: video, stage: "video", polls: 0 });
        return;
      }

      // Hedra's output URLs are signed and expire; keep our own copy.
      const mp4 = await fetch(out.url);
      if (!mp4.ok) throw new Error(`download failed ${mp4.status}`);
      const storageId = await ctx.storage.store(new Blob([await mp4.arrayBuffer()], { type: "video/mp4" }));
      await ctx.runMutation(internal.runs.patchInterview, { crowdId, interviewStatus: "ready", interviewVideo: storageId });
    } catch (err) {
      await failInterview(ctx, crowdId, err);
    }
  },
});

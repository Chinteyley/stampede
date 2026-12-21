"use client";
// The war room: every synthetic user's browser streaming live in one grid,
// their thoughts and breakages in a feed, then the verdict and exit interviews.
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { personaById } from "@/convex/personas";
import { Avatar } from "./Avatar";

type View = NonNullable<FunctionReturnType<typeof api.runs.get>>;
type User = View["crowd"][number];
type Event = View["events"][number];

const USER_LABEL: Record<User["status"], string> = {
  waiting: "in line",
  booting: "opening browser",
  browsing: "browsing",
  stuck: "stuck",
  quit: "quit",
  succeeded: "made it",
  error: "error",
};

const USER_COLOR: Record<User["status"], string> = {
  waiting: "var(--ink-3)",
  booting: "var(--gold)",
  browsing: "var(--ok)",
  stuck: "var(--warn)",
  quit: "var(--bad)",
  succeeded: "var(--ok)",
  error: "var(--ink-3)",
};

const EVENT_STYLE: Record<Event["kind"], { label: string; color: string }> = {
  arrive: { label: "ARRIVE", color: "var(--ink-3)" },
  action: { label: "ACT", color: "var(--ink-2)" },
  stuck: { label: "STUCK", color: "var(--warn)" },
  rage: { label: "RAGE", color: "var(--bad)" },
  crash: { label: "CRASH", color: "var(--bad)" },
  quit: { label: "QUIT", color: "var(--bad)" },
  success: { label: "DONE", color: "var(--ok)" },
  memory: { label: "MEMORY", color: "var(--gold)" },
};

const RUN_LABEL: Record<View["run"]["status"], string> = {
  mapping: "Mapping the site",
  stampeding: "Stampede in progress",
  interviewing: "Writing the verdict",
  done: "Done",
  failed: "Failed",
};

function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function WarRoom({ runId }: { runId: Id<"runs"> }) {
  const view = useQuery(api.runs.get, { runId });
  const [focus, setFocus] = useState<Id<"crowd"> | null>(null);
  const live = view ? !["done", "failed"].includes(view.run.status) : false;
  const now = useNow(live);

  if (view === undefined) return <div className="p-8 font-mono text-sm text-ink-3">connecting…</div>;
  if (view === null) return <div className="p-8 font-mono text-sm text-ink-3">no such stampede</div>;

  const { run, crowd, events } = view;
  const elapsed = (run.finishedAt ?? now) - run.startedAt;
  const count = (s: User["status"][]) => crowd.filter((c) => s.includes(c.status)).length;
  const focused = crowd.find((c) => c._id === focus) ?? null;

  return (
    <main className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-ground/90 px-4 py-3 backdrop-blur sm:px-6">
        <Link href="/" className="display text-lg font-black">
          STAMPEDE
        </Link>
        <div className="font-mono text-sm text-ink">{run.host}</div>
        <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider">
          <span
            className={`h-2 w-2 rounded-full ${live ? "live-dot" : ""}`}
            style={{ background: run.status === "failed" ? "var(--bad)" : live ? "var(--hot)" : "var(--ok)" }}
          />
          {RUN_LABEL[run.status]}
          <span className="tabular-nums text-ink-3">{clock(elapsed)}</span>
        </div>
        <div className="ml-auto flex gap-4 font-mono text-xs tabular-nums">
          <Stat label="browsing" value={count(["booting", "browsing"])} color="var(--ok)" />
          <Stat label="stuck" value={count(["stuck"])} color="var(--warn)" />
          <Stat label="quit" value={count(["quit"])} color="var(--bad)" />
          <Stat label="made it" value={count(["succeeded"])} color="var(--ink)" />
        </div>
      </header>

      {run.status === "failed" && (
        <div className="mx-4 mt-4 rounded-xl border border-bad/50 bg-bad/10 px-4 py-3 text-sm sm:mx-6">{run.error}</div>
      )}

      {run.verdict && <VerdictPanel verdict={run.verdict} />}

      <div className="grid flex-1 gap-4 p-4 sm:p-6 xl:grid-cols-[1fr_380px]">
        <section>
          {run.goal && (
            <p className="mb-3 font-mono text-xs text-ink-3">
              GOAL <span className="text-ink-2">{run.goal}</span>
              {run.routes.length > 1 && <span> · {run.routes.length} routes mapped</span>}
            </p>
          )}
          {crowd.length === 0 ? (
            <MappingState host={run.host} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {crowd.map((u) => (
                <Tile key={u._id} user={u} onOpen={() => setFocus(u._id)} />
              ))}
            </div>
          )}
          {crowd.some((c) => c.interviewStatus) && <Interviews crowd={crowd} />}
        </section>
        <Feed events={events} startedAt={run.startedAt} />
      </div>

      {focused && <Replay user={focused} events={events} onClose={() => setFocus(null)} />}
    </main>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-base font-semibold" style={{ color }}>
        {value}
      </span>
      <span className="text-ink-3">{label}</span>
    </span>
  );
}

function MappingState({ host }: { host: string }) {
  return (
    <div className="flex aspect-[16/7] flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-panel">
      <div className="h-2 w-2 rounded-full bg-gold live-dot" />
      <p className="mt-4 font-mono text-sm text-ink-2">Firecrawl is mapping {host}</p>
      <p className="mt-1 text-sm text-ink-3">Claude is handing each persona a task</p>
    </div>
  );
}

function Tile({ user, onOpen }: { user: User; onOpen: () => void }) {
  const p = personaById(user.personaId);
  const active = ["booting", "browsing", "stuck"].includes(user.status);
  const ended = user.status === "quit" || user.status === "succeeded" || user.status === "error";
  const meter = user.frustration;
  const meterColor = meter > 66 ? "var(--bad)" : meter > 33 ? "var(--warn)" : "var(--ok)";

  return (
    <button
      onClick={onOpen}
      className={`group relative aspect-[16/10] overflow-hidden rounded-2xl border-2 bg-panel text-left ${user.status === "stuck" ? "shake" : ""}`}
      style={{ borderColor: user.status === "stuck" ? "var(--warn)" : user.status === "quit" ? "var(--bad)" : `${p.color}66` }}
    >
      {active && user.liveViewUrl ? (
        <iframe
          src={user.liveViewUrl}
          title={`${p.name}'s browser`}
          sandbox="allow-same-origin allow-scripts"
          className="pointer-events-none absolute inset-0 h-full w-full border-0"
        />
      ) : user.shotUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={user.shotUrl}
          alt=""
          className={`absolute inset-0 h-full w-full object-cover object-top ${ended ? "opacity-50 grayscale" : ""}`}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center font-mono text-xs text-ink-3">
          {USER_LABEL[user.status]}…
        </div>
      )}

      <div className="absolute inset-x-0 top-0 flex items-center gap-2 bg-gradient-to-b from-black/85 to-transparent p-3">
        <Avatar persona={p} size={28} />
        <div className="min-w-0">
          <div className="text-sm font-semibold leading-tight">{p.name}</div>
          <div className="truncate text-[11px] leading-tight text-ink-2">{p.tagline}</div>
        </div>
        <div className="ml-auto flex items-center gap-1.5 rounded-full bg-black/70 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider">
          <span className={`h-1.5 w-1.5 rounded-full ${active ? "live-dot" : ""}`} style={{ background: USER_COLOR[user.status] }} />
          {USER_LABEL[user.status]}
        </div>
      </div>

      <div className="absolute right-3 top-14 flex w-24 flex-col items-end gap-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${meter}%`, background: meterColor }} />
        </div>
        <span className="font-mono text-[10px] text-ink-2">frustration {meter}</span>
      </div>

      {ended && (
        <div
          className="display absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-6 rounded-lg border-4 px-4 py-1 text-3xl font-black"
          style={{ color: USER_COLOR[user.status], borderColor: USER_COLOR[user.status] }}
        >
          {user.status === "succeeded" ? "MADE IT" : user.status === "quit" ? "QUIT" : "ERROR"}
        </div>
      )}

      {(user.thought || user.outcome) && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent p-3 pt-8">
          <p key={user.thought} className="rise text-sm leading-snug text-ink">
            “{ended ? user.outcome : user.thought}”
          </p>
          <p className="mt-1 truncate font-mono text-[10px] text-ink-3">
            step {user.steps} · {user.currentUrl ? new URL(user.currentUrl).pathname : ""}
          </p>
        </div>
      )}
    </button>
  );
}

function Feed({ events, startedAt }: { events: Event[]; startedAt: number }) {
  return (
    <aside className="flex max-h-[calc(100vh-88px)] flex-col overflow-hidden rounded-2xl border border-line bg-panel xl:sticky xl:top-[72px]">
      <div className="border-b border-line px-4 py-3 font-mono text-xs uppercase tracking-[0.2em] text-ink-3">Live feed</div>
      <ol className="flex-1 space-y-px overflow-y-auto">
        {events.map((e) => {
          const p = personaById(e.personaId);
          const s = EVENT_STYLE[e.kind];
          return (
            <li key={e._id} className="rise flex gap-3 px-4 py-2.5">
              <Avatar persona={p} size={22} ring={false} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 font-mono text-[10px]">
                  <span style={{ color: s.color }} className="font-semibold tracking-wider">
                    {s.label}
                  </span>
                  <span className="text-ink-3">{p.name}</span>
                  <span className="ml-auto tabular-nums text-ink-3">{clock(e._creationTime - startedAt)}</span>
                </div>
                <p className={`mt-0.5 text-[13px] leading-snug ${e.kind === "action" || e.kind === "arrive" ? "text-ink-2" : "text-ink"}`}>
                  {e.text}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

const SEVERITY_COLOR = { blocker: "var(--bad)", major: "var(--warn)", minor: "var(--ink-3)" } as const;

function VerdictPanel({ verdict }: { verdict: NonNullable<View["run"]["verdict"]> }) {
  const scoreColor = verdict.score >= 75 ? "var(--ok)" : verdict.score >= 45 ? "var(--warn)" : "var(--bad)";
  return (
    <section className="rise mx-4 mt-4 rounded-2xl border border-line bg-panel p-5 sm:mx-6 sm:p-6">
      <div className="flex flex-wrap items-center gap-6">
        <div
          className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-4"
          style={{ borderColor: scoreColor }}
        >
          <span className="display text-2xl font-black tabular-nums">{verdict.score}</span>
          <span className="font-mono text-[9px] uppercase text-ink-3">ready</span>
        </div>
        <h2 className="display min-w-0 flex-1 text-3xl font-black leading-tight sm:text-4xl">{verdict.headline}</h2>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {verdict.issues.map((i) => (
          <article key={i.title} className="rounded-xl border border-line bg-ground p-4">
            <div className="flex items-center gap-2">
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-black"
                style={{ background: SEVERITY_COLOR[i.severity] }}
              >
                {i.severity}
              </span>
              <span className="truncate font-mono text-[11px] text-ink-3">{i.who.join(", ")}</span>
            </div>
            <h3 className="mt-2 font-semibold leading-snug">{i.title}</h3>
            <p className="mt-1.5 text-sm leading-snug text-ink-2">{i.evidence}</p>
            <p className="mt-2 text-sm leading-snug text-ink">
              <span className="font-mono text-[11px] text-ok">FIX </span>
              {i.fix}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

const INTERVIEW_LABEL = {
  writing: "Writing what they'd say…",
  voicing: "Hedra is recording their voice…",
  filming: "Hedra is filming the interview…",
  ready: "",
  failed: "Interview unavailable",
} as const;

function Interviews({ crowd }: { crowd: User[] }) {
  return (
    <section className="mt-8">
      <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-ink-3">Exit interviews</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
        {crowd
          .filter((c) => c.interviewStatus)
          .map((c) => {
            const p = personaById(c.personaId);
            return (
              <article key={c._id} className="overflow-hidden rounded-2xl border border-line bg-panel">
                {c.videoUrl ? (
                  <video src={c.videoUrl} controls playsInline className="aspect-video w-full bg-ground object-cover" />
                ) : c.interviewStatus === "voicing" || c.interviewStatus === "filming" ? (
                  <div className="flex aspect-video flex-col items-center justify-center gap-3 bg-ground">
                    <Avatar persona={p} size={72} />
                    <span className="font-mono text-xs text-ink-3">{INTERVIEW_LABEL[c.interviewStatus]}</span>
                  </div>
                ) : null}
                <div className="p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {!c.videoUrl && <Avatar persona={p} size={28} ring={false} />}
                    {p.name}
                    <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: USER_COLOR[c.status] }}>
                      {USER_LABEL[c.status]}
                    </span>
                  </div>
                  {c.interviewScript && <p className="mt-1.5 text-sm leading-snug text-ink-2">“{c.interviewScript}”</p>}
                </div>
              </article>
            );
          })}
      </div>
    </section>
  );
}

function Replay({ user, events, onClose }: { user: User; events: Event[]; onClose: () => void }) {
  const p = personaById(user.personaId);
  const mine = events.filter((e) => e.crowdId === user._id).sort((a, b) => a._creationTime - b._creationTime);
  return (
    <div className="fixed inset-0 z-30 flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-5xl rounded-2xl border border-line bg-panel p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3">
          <Avatar persona={p} size={40} />
          <div>
            <div className="font-semibold">
              {p.name}, {p.age} · <span className="text-ink-2">{p.tagline}</span>
            </div>
            <div className="text-sm text-ink-3">Task: {user.task}</div>
          </div>
          <button onClick={onClose} className="ml-auto rounded-lg border border-line px-3 py-1 font-mono text-xs text-ink-2 hover:text-ink">
            close
          </button>
        </div>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((e, i) => {
            const s = EVENT_STYLE[e.kind];
            return (
              <li key={e._id} className="overflow-hidden rounded-xl border border-line bg-ground">
                {e.shotUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={e.shotUrl} alt="" className="aspect-[16/10] w-full object-cover object-top" />
                )}
                <div className="p-3">
                  <div className="font-mono text-[10px]">
                    <span className="text-ink-3">{i + 1}. </span>
                    <span style={{ color: s.color }}>{s.label}</span>
                  </div>
                  <p className="mt-1 text-sm leading-snug">{e.text}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

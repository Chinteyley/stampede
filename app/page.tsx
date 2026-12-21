"use client";

import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api } from "@/convex/_generated/api";
import { PERSONAS } from "@/convex/personas";

const STATUS_COLOR: Record<string, string> = {
  mapping: "var(--gold)",
  stampeding: "var(--hot)",
  interviewing: "var(--gold)",
  done: "var(--ok)",
  failed: "var(--bad)",
};

export default function Home() {
  const router = useRouter();
  const start = useMutation(api.runs.start);
  const recent = useQuery(api.runs.recent);
  const [url, setUrl] = useState("");
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const runId = await start({ url, brief: brief || undefined });
      router.push(`/run/${runId}`);
    } catch (err) {
      setError(err instanceof ConvexError ? String(err.data) : "Couldn't start the stampede. Try again.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-24 pt-8 sm:px-8">
      <nav className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="display text-xl font-black tracking-tight">STAMPEDE</span>
          <span className="rounded-full border border-line px-2 py-0.5 font-mono text-[11px] text-ink-3">beta</span>
        </div>
        <div className="flex items-center gap-5 font-mono text-xs text-ink-2">
          <a href="/film/stampede-demo.mp4" className="hover:text-ink">watch the demo</a>
          <a href="https://github.com/Chinteyley/stampede" className="hover:text-ink">github</a>
        </div>
      </nav>

      <section className="mt-16 sm:mt-24">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-hot">AI user testing, in real browsers</p>
        <h1 className="display mt-4 max-w-4xl text-5xl font-black leading-[0.95] sm:text-7xl">
          Your users won&apos;t tell you why they left. <span className="text-hot">Ours will.</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-ink-2">
          Paste a URL. A crowd of AI users goes through it in real cloud browsers, live. You watch where they get stuck, then
          each one who quits tells you why, on camera.
        </p>

        <form onSubmit={onSubmit} className="mt-10 max-w-3xl">
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-panel p-3 sm:flex-row">
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="yourapp.com"
              aria-label="Website URL"
              required
              className="min-w-0 flex-1 rounded-xl bg-ground px-4 py-3 font-mono text-base text-ink outline-none ring-hot/60 placeholder:text-ink-3 focus:ring-2"
            />
            <button
              disabled={busy}
              className="display rounded-xl bg-hot px-6 py-3 text-base font-black text-black transition active:scale-[0.97] disabled:opacity-60"
            >
              {busy ? "Gathering the crowd…" : "Stampede it"}
            </button>
          </div>
          <input
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="Optional: what should they try? e.g. 'buy a gift under $30'"
            aria-label="Test brief"
            className="mt-3 w-full rounded-xl border border-line bg-transparent px-4 py-2.5 text-sm text-ink outline-none placeholder:text-ink-3 focus:border-ink-3"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <button
              type="button"
              onClick={() => setUrl(`${window.location.origin}/shop`)}
              className="rounded-full border border-line px-3 py-1 font-mono text-xs text-ink-2 hover:border-ink-3 hover:text-ink"
            >
              try it on our demo shop →
            </button>
            {error && <span className="text-bad">{error}</span>}
          </div>
        </form>
      </section>

      <section className="mt-20">
        <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-ink-3">The crowd</h2>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {PERSONAS.map((p) => (
            <div key={p.id} className="overflow-hidden rounded-2xl border border-line bg-panel">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/personas/${p.id}.svg`} alt={`${p.name}, illustrated`} className="aspect-square w-full" />
              <div className="px-4 pt-3 font-semibold">
                {p.name}, {p.age}
              </div>
              <div className="px-4 pb-4 pt-1 text-sm leading-snug text-ink-2">{p.tagline}</div>
            </div>
          ))}
        </div>
      </section>

      {recent && recent.length > 0 && (
        <section className="mt-16">
          <h2 className="font-mono text-xs uppercase tracking-[0.2em] text-ink-3">Recent stampedes</h2>
          <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-panel">
            {recent.map((r) => (
              <li key={r._id}>
                <Link href={`/run/${r._id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-panel-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: STATUS_COLOR[r.status] }} />
                  <span className="font-mono text-sm">{r.host}</span>
                  <span className="flex-1 truncate text-sm text-ink-2">{r.headline ?? r.status}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

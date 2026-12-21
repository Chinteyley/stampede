# Stampede

**Your users won't tell you why they left. Ours will.**

Paste a URL. Stampede sends a crowd of AI users through your site in real cloud browsers, all at once. You watch every browser live in one war room. When someone gets stuck, rage-clicks or hits a crash, it's pinned to the feed with a screenshot. When the crowd is done, you get a ranked launch-readiness verdict, and every user who quit records an exit interview telling you why.

Live: https://stampede-sooty.vercel.app · Try it on the bundled demo store: https://stampede-sooty.vercel.app/shop

Films: [54 s demo](https://stampede-sooty.vercel.app/film/stampede-demo.mp4) · [29 s launch cut](https://stampede-sooty.vercel.app/film/stampede-launch.mp4)

## The crowd

| Persona | How they use the web |
| --- | --- |
| Maya, 34 | On her phone between trains. Taps the biggest button, leaves after two failures. |
| Walter, 71 | First time buying online. Reads everything, distrusts icons without words. |
| Priya, 28 | Screen-reader user. Gets only accessible names, never a screenshot. |
| Kai, 19 | Pastes emoji and long strings into every field, double-submits. |
| Jonas, 45 | Shops in German, wants the full total with tax before paying. |
| Dana, 39 | Buys for a team of 40. Looks for plans, invoices and bulk pricing. |

Each persona is driven step by step by Claude: it looks at the page (a screenshot plus a numbered list of controls, or for Priya only their accessible names), thinks aloud in character, and picks one action. Playwright performs it over CDP in a cloud browser. JavaScript errors and 5xx responses are caught as crashes; repeated clicks that change nothing are flagged as rage clicks.

Personas are returning users. After each visit they write what happened into Supermemory, scoped to the site, and the next stampede on that site starts with them remembering it ("the pricing page is fixed now").

## How it's built

```
URL ──▶ Firecrawl map + scrape ──▶ Claude plans one goal and a task per persona
                                         │
           ┌─────────────────────────────┴─────────────────────────────┐
           ▼                                                           ▼
  Anchor Browser session (Firecrawl browser as fallback)      ... one per persona
  Playwright over CDP ◀──▶ Claude (persona) ── each step ──▶ Convex mutation
           │                                                           │
           ▼                                                           ▼
   Supermemory (returning-user memory)             war room updates live (useQuery)
           │
           ▼
  Exit interview: Claude writes it ▶ Hedra voices it (ElevenLabs v3) ▶ Hedra films it (OmniHuman 1.5)
  Verdict: Claude ranks the issues ▶ Photon sends it back over iMessage
```

| Partner | What it does here | Where |
| --- | --- | --- |
| Convex | Runs, crowd and event tables; scheduler fans out one action per persona and polls Hedra jobs; realtime war room; file storage for screenshots and interview videos; Photon component and HTTP route | `convex/` |
| Anchor Browser | The crowd's cloud browsers: CDP sessions, live view embeds, recordings | `convex/browsers.ts` |
| Firecrawl | Maps and scrapes the site before the run; fallback browser sessions | `convex/mapper.ts`, `convex/browsers.ts` |
| Supermemory | Per-site, per-persona memory across runs | `convex/memory.ts` |
| Hedra | Exit-interview voice and talking-portrait video | `convex/interviews.ts` |
| Photon | Text Stampede a URL over iMessage, get the verdict back | `convex/photon.ts`, `convex/imessage.ts`, `convex/http.ts` |

Claude (`claude-haiku-5-5` for each browsing step, `claude-sonnet-5-5` for planning, interviews and the verdict) is called with your own `ANTHROPIC_API_KEY`, or through the Convex AI Gateway on paid plans.

## The demo store

`/shop` is Snowdrift Supply Co., a small store with real-world bugs planted on purpose so you can watch the crowd find them:

- an icon-only cart button with no accessible name
- a mobile promo banner that covers the product buttons
- an unlabeled arrow as the only way to checkout
- shipping that appears only on the last step
- an order endpoint that returns 500 for non-ASCII names, while the button spins forever
- a "team orders" page with no prices

## Run it yourself

```bash
bun install
npx convex dev            # creates a Convex deployment
bun run dev
```

Set these on the Convex deployment (`npx convex env set NAME value`):

| Variable | Needed for |
| --- | --- |
| `ANTHROPIC_API_KEY` | Claude (skip on a paid Convex plan to use the AI Gateway) |
| `ANCHORBROWSER_API_KEY` | Cloud browsers |
| `FIRECRAWL_API_KEY` | Site mapping and fallback browsers |
| `SUPERMEMORY_API_KEY` | Returning-user memory (optional) |
| `HEDRA_API_KEY` | Video exit interviews (optional; transcripts otherwise) |
| `PHOTON_PROJECT_ID`, `PHOTON_API_KEY`, `PHOTON_WEBHOOK_SECRET` | iMessage (optional) |
| `SITE_URL` | Public URL of the app, for links and persona portraits |

Persona characters: DiceBear "Notionists" by Zoish (CC0), generated by `scripts/personas-art.ts`.

Built for [Build Break](https://buildbreak.sh). Build log: [`hackathon.md`](./hackathon.md).

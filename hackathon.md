# Hackathon log

- **Project:** Stampede
- **Event:** Build Break
- **What it does:** Sends a crowd of AI personas through any website in real cloud browsers, streams them live, and returns a ranked verdict plus exit interviews from the users who quit.
- **Live app:** https://stampede-sooty.vercel.app
- **Repo:** https://github.com/Chinteyley/stampede
- **Frontend:** Vercel
- **Convex deployment:** https://dazzling-bullfrog-822.convex.cloud
- **Components:** @photon-ai/convex
- **Partner stack:** convex, firecrawl, photon, supermemory, hedra, anchorbrowser
- **Convex features:** schema, indexes, queries, mutations, actions, Node actions, HTTP actions, scheduled functions, file storage, realtime queries, registered component
- **Auth:** none
- **AI models:** claude-haiku-5-5, claude-sonnet-5-5
- **Started:** 2026-12-21T03:48:17Z
- **Last updated:** 2026-12-21T03:48:17Z

## Partner evidence

- **Convex:** runs, crowd and events tables; scheduler fans out one browser action per persona and polls Hedra jobs; realtime war room; screenshots and videos in file storage (`convex/schema.ts`, `convex/runs.ts`, `convex/crowd.ts`, `components/WarRoom.tsx`)
- **Firecrawl:** maps and scrapes the target site to plan persona tasks; browser sessions as the fallback provider (`convex/mapper.ts`, `convex/browsers.ts`)
- **Photon:** `@photon-ai/convex` component receives iMessages with a URL, starts a run and texts the verdict back (`convex/convex.config.ts`, `convex/photon.ts`, `convex/imessage.ts`, `convex/http.ts`)
- **Supermemory:** per-site, per-persona memory so returning users remember earlier visits (`convex/memory.ts`)
- **Hedra:** exit-interview voice (ElevenLabs v3) and talking-portrait video (OmniHuman 1.5) via `api.hedra.com`; transcript-only until `HEDRA_API_KEY` is set (`convex/interviews.ts`)
- **Anchor Browser:** primary provider for the crowd's cloud browsers, CDP plus live view (`convex/browsers.ts`)

## Log

### 2026-12-21 - e33d895
Built Stampede end to end. A run maps the site with Firecrawl, Claude assigns each persona a task, and one Node action per persona drives a cloud browser over CDP (Anchor first, Firecrawl browsers as fallback), logging thoughts, stuck moments, rage clicks and crashes to Convex so the war room updates live. When the crowd leaves, Claude writes a ranked verdict and per-persona exit interviews for Hedra to film; Supermemory carries each persona's memory to the next run on the same site; Photon takes a URL over iMessage and sends the verdict back. Includes Snowdrift Supply, a demo store with planted UX bugs (`convex/`, `components/WarRoom.tsx`, `app/shop/`).

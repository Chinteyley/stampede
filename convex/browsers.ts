"use node";
// Where the crowd's browsers come from. Anchor Browser is the primary
// provider; Firecrawl's browser sessions are the fallback when Anchor is out
// of capacity or credit. Both hand back a CDP URL and an embeddable live view.
import { Sessions, client as anchor } from "anchorbrowser";
import Firecrawl from "@mendable/firecrawl-js";
import type { Persona } from "./personas";

export type CloudBrowser = {
  provider: "anchor" | "firecrawl";
  sessionId: string;
  cdpUrl: string;
  liveViewUrl?: string;
  close: () => Promise<void>;
};

async function openAnchor(persona: Persona): Promise<CloudBrowser> {
  const apiKey = process.env.ANCHORBROWSER_API_KEY;
  if (!apiKey) throw new Error("ANCHORBROWSER_API_KEY is not set");
  anchor.setConfig({ auth: () => apiKey });
  const create = () =>
    Sessions.createSession({
      body: {
        session: { recording: { active: true }, timeout: { max_duration: 10, idle_timeout: 1 } },
        browser: { viewport: persona.viewport },
      },
    });
  // Anchor rate-limits session creation when the whole crowd arrives at once,
  // so a 429 waits a moment instead of pushing that user onto the fallback.
  // The SDK throws the parsed error body, e.g. { error: { code: 429, message } }.
  let session: Awaited<ReturnType<typeof create>> | undefined;
  for (let attempt = 0; !session; attempt++) {
    try {
      session = await create();
    } catch (err) {
      const body = (err as { error?: { code?: number; message?: string } }).error;
      if (body?.code !== 429 || attempt >= 3) throw new Error(`Anchor ${body?.code ?? ""} ${body?.message ?? String(err)}`);
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  const id = session.data?.id;
  const cdp = session.data?.cdp_url;
  if (!id || !cdp) throw new Error("Anchor returned no session");
  return {
    provider: "anchor",
    sessionId: id,
    cdpUrl: cdp,
    liveViewUrl: session.data?.live_view_url,
    close: async () => {
      await Sessions.deleteSession({ path: { session_id: id } });
    },
  };
}

async function openFirecrawl(persona: Persona): Promise<CloudBrowser> {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error("FIRECRAWL_API_KEY is not set");
  const firecrawl = new Firecrawl({ apiKey });
  // Real users see the cookie banners and promos, so don't block them.
  const res = await firecrawl.browser({
    ttl: 600,
    activityTtl: 120,
    streamWebView: true,
    blockAds: false,
    location: { country: persona.locale.split("-")[1] ?? "US" },
  });
  if (!res.success || !res.id || !res.cdpUrl) throw new Error(`Firecrawl browser failed: ${res.error ?? "no session"}`);
  const id = res.id;
  return {
    provider: "firecrawl",
    sessionId: id,
    cdpUrl: res.cdpUrl,
    liveViewUrl: res.liveViewUrl,
    close: async () => {
      await firecrawl.deleteBrowser(id);
    },
  };
}

export async function openBrowser(persona: Persona): Promise<CloudBrowser> {
  const order = process.env.BROWSER_PROVIDER === "firecrawl" ? [openFirecrawl, openAnchor] : [openAnchor, openFirecrawl];
  const errors: string[] = [];
  for (const open of order) {
    try {
      return await open(persona);
    } catch (err) {
      errors.push(String(err).slice(0, 160));
    }
  }
  throw new Error(`No browser available: ${errors.join(" | ")}`);
}

// The crowd. Each persona is a stable synthetic user: how they see the page,
// how patient they are, and how they talk in their exit interview.

export type Persona = {
  id: string;
  name: string;
  age: number;
  tagline: string;
  color: string;
  viewport: { width: number; height: number };
  locale: string;
  // "screen" personas get a screenshot; "a11y" personas only get the
  // accessible names of controls, like a screen-reader user.
  sees: "screen" | "a11y";
  // Failed attempts tolerated before they give up.
  patience: number;
  // How they behave, given to the model that drives them.
  style: string;
  voice: string;
  // Hedra ElevenLabs voice for the exit interview, picked once from
  // GET /v3/models/elevenlabs-v3/voices.
  voiceId?: string;
};

export const PERSONAS: Persona[] = [
  {
    id: "maya",
    name: "Maya",
    age: 34,
    tagline: "On her phone, between trains",
    color: "#FF5C39",
    viewport: { width: 390, height: 844 },
    locale: "en-US",
    sees: "screen",
    patience: 2,
    style:
      "You are in a hurry on your phone. You skim, tap the biggest obvious button, and never read fine print. Two failures and you leave.",
    voice: "brisk, slightly out of breath, friendly but done with it",
  },
  {
    id: "walter",
    name: "Walter",
    age: 71,
    tagline: "First time buying online",
    color: "#F2C14E",
    viewport: { width: 1280, height: 800 },
    locale: "en-US",
    sees: "screen",
    patience: 4,
    style:
      "You are new to online shopping. You read carefully, distrust icons without words, and get confused by jargon. You type slowly and correctly.",
    voice: "warm, slow, a little puzzled, polite",
  },
  {
    id: "priya",
    name: "Priya",
    age: 28,
    tagline: "Navigates by screen reader",
    color: "#7B61FF",
    viewport: { width: 1280, height: 800 },
    locale: "en-US",
    sees: "a11y",
    patience: 3,
    style:
      "You are blind and use a screen reader. You only know what the accessible names of controls tell you. An unlabeled button is invisible to you.",
    voice: "calm, precise, matter-of-fact",
  },
  {
    id: "kai",
    name: "Kai",
    age: 19,
    tagline: "Pastes emoji into every field",
    color: "#2EE6A6",
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
    sees: "screen",
    patience: 5,
    style:
      "You are a chaos tester at heart. You put emoji, very long strings and odd characters in fields, double-submit forms, and hit back mid-flow. You still try to finish.",
    voice: "playful, fast, amused",
  },
  {
    id: "jonas",
    name: "Jonas",
    age: 45,
    tagline: "Shops in German, checks every price",
    color: "#3FA9F5",
    viewport: { width: 1366, height: 768 },
    locale: "de-DE",
    sees: "screen",
    patience: 3,
    style:
      "You are a careful German shopper. You want the total price with shipping and tax before you commit, and you notice when currency or numbers look wrong.",
    voice: "measured, dry, skeptical, light German accent",
  },
  {
    id: "dana",
    name: "Dana",
    age: 39,
    tagline: "Buying for a team of 40",
    color: "#FF4FA3",
    viewport: { width: 1512, height: 982 },
    locale: "en-US",
    sees: "screen",
    patience: 3,
    style:
      "You buy for a company. You look for pricing, plans, invoices and anything that says bulk or team. 'Contact sales' with no numbers annoys you.",
    voice: "crisp, professional, impatient with fluff",
  },
];

export function personaById(id: string): Persona {
  const p = PERSONAS.find((x) => x.id === id);
  if (!p) throw new Error(`unknown persona ${id}`);
  return p;
}

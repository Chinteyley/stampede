// Generates the persona characters (DiceBear "Notionists" by Zoish, CC0) into public/personas.
// Run: bun scripts/personas-art.ts
import { writeFileSync } from "node:fs";
import { createAvatar } from "@dicebear/core";
import { notionists } from "@dicebear/collection";

const CAST: Record<string, { color: string; o: Record<string, unknown> }> = {
  maya: { color: "FF5C39", o: { hair: ["variant47"], gesture: ["handPhone"], gestureProbability: 100, glassesProbability: 0, beardProbability: 0, lips: ["variant05"], brows: ["variant02"] } },
  walter: { color: "F2C14E", o: { hair: ["variant42"], glasses: ["variant11"], glassesProbability: 100, beard: ["variant08"], beardProbability: 100, gestureProbability: 0, brows: ["variant10"] } },
  priya: { color: "7B61FF", o: { hair: ["variant08"], glassesProbability: 0, beardProbability: 0, gesture: ["hand"], gestureProbability: 100, lips: ["variant13"], brows: ["variant05"] } },
  kai: { color: "2EE6A6", o: { hair: ["variant51"], glassesProbability: 0, beardProbability: 0, gesture: ["point"], gestureProbability: 100, lips: ["variant20"], eyes: ["variant04"], brows: ["variant07"] } },
  jonas: { color: "3FA9F5", o: { hair: ["variant38"], glasses: ["variant08"], glassesProbability: 100, beard: ["variant02"], beardProbability: 100, gestureProbability: 0, brows: ["variant11"] } },
  dana: { color: "FF4FA3", o: { hair: ["variant48"], glassesProbability: 0, beardProbability: 0, gesture: ["ok"], gestureProbability: 100, lips: ["variant08"], brows: ["variant03"] } },
};

for (const [id, c] of Object.entries(CAST)) {
  const svg = createAvatar(notionists, { seed: id, backgroundColor: [c.color], ...c.o } as Parameters<typeof createAvatar>[1]).toString();
  writeFileSync(`public/personas/${id}.svg`, svg);
}

import type { Persona } from "@/convex/personas";

export function Avatar({ persona, size = 40, ring = true }: { persona: Persona; size?: number; ring?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/personas/${persona.id}.svg`}
      alt={persona.name}
      width={size}
      height={size}
      className="shrink-0 rounded-full object-cover"
      style={{
        width: size,
        height: size,
        boxShadow: ring ? `0 0 0 2px var(--ground), 0 0 0 4px ${persona.color}` : undefined,
        background: persona.color,
      }}
    />
  );
}

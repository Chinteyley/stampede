"use client";
import { PRODUCTS, addToCart } from "./cart-store";
import { useState } from "react";

export default function Shop() {
  const [added, setAdded] = useState<string | null>(null);
  return (
    <>
      <section className="py-6">
        <h1 className="text-4xl font-bold leading-tight sm:text-5xl">Cozy goods for cold days.</h1>
        <p className="mt-3 max-w-xl text-lg text-[#6b625a]">Small-batch winter essentials, shipped from Vermont.</p>
      </section>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {PRODUCTS.map((p) => (
          <article key={p.id} className="flex flex-col rounded-lg bg-white p-3 shadow-sm">
            <div className="aspect-square rounded" style={{ background: `linear-gradient(135deg, ${p.hue}, #2b2622)` }} />
            <h2 className="mt-3 font-bold leading-tight">{p.name}</h2>
            <p className="text-sm text-[#6b625a]">{p.blurb}</p>
            <p className="mt-1 font-bold">${p.price}</p>
            <button
              onClick={() => {
                addToCart(p.id);
                setAdded(p.id);
              }}
              className="mt-auto rounded bg-[#2b2622] py-2 text-sm text-white"
            >
              {added === p.id ? "Added ✓" : "Add to cart"}
            </button>
          </article>
        ))}
      </div>
    </>
  );
}

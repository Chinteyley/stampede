"use client";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "./cart-store";

export function ShopHeader() {
  const cart = useCart();
  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  return (
    <header className="border-b border-[#e4dcd2] bg-white">
      <div className="mx-auto flex max-w-5xl items-center gap-6 px-5 py-4">
        <Link href="/shop" className="text-xl font-bold tracking-tight">
          ❄ Snowdrift Supply Co.
        </Link>
        <nav className="ml-auto flex items-center gap-5 text-sm">
          <Link href="/shop">Shop</Link>
          <Link href="/shop/team">Team orders</Link>
          {/* Planted bug: icon-only cart button with no accessible name. */}
          <Link href="/shop/cart" className="relative rounded-full p-2 hover:bg-[#f1ebe3]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6" />
              <circle cx="10" cy="20" r="1.3" />
              <circle cx="17" cy="20" r="1.3" />
            </svg>
            {count > 0 && (
              <span className="absolute -right-1 -top-1 rounded-full bg-[#c8553d] px-1.5 text-[11px] font-bold text-white">
                {count}
              </span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}

// Planted bug: on small screens this banner sits over the product buttons,
// and its close control is a 10px glyph.
export function PromoBanner() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-10 bg-[#2b2622] px-5 py-6 text-[#f7f3ee] sm:py-3">
      <div className="mx-auto flex max-w-5xl items-center gap-4">
        <p className="flex-1 text-base sm:text-sm">
          🎁 Holiday drop: free gift wrap on every order. Join 40,000 cozy people on our list for 10% off.
        </p>
        <button onClick={() => setOpen(false)} className="text-[10px] opacity-60">
          ✕
        </button>
      </div>
      <div className="mx-auto mt-3 max-w-5xl sm:hidden">
        <input placeholder="you@email.com" className="w-full rounded bg-white/10 px-3 py-3 text-sm" />
        <button className="mt-2 w-full rounded bg-[#c8553d] py-3 text-sm font-bold">Get 10% off</button>
      </div>
    </div>
  );
}

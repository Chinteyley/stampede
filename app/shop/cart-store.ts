"use client";
// Demo store cart, kept in localStorage so it survives page loads.
import { useSyncExternalStore } from "react";

export type Product = { id: string; name: string; price: number; blurb: string; hue: string };

export const PRODUCTS: Product[] = [
  { id: "beanie", name: "Merino Beanie", price: 24, blurb: "Ribbed, warm, one size.", hue: "#c8553d" },
  { id: "candle", name: "Cedar & Smoke Candle", price: 18, blurb: "40-hour soy burn.", hue: "#588b8b" },
  { id: "mug", name: "Enamel Camp Mug", price: 16, blurb: "12 oz, speckled blue.", hue: "#2d5d7b" },
  { id: "blanket", name: "Flannel Throw", price: 64, blurb: "Brushed cotton, 50×60 in.", hue: "#8c6a4f" },
];

const KEY = "snowdrift-cart";
const listeners = new Set<() => void>();
let cache: string | null = null;

function read(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

export function addToCart(id: string) {
  const cart = read();
  cart[id] = (cart[id] ?? 0) + 1;
  localStorage.setItem(KEY, JSON.stringify(cart));
  listeners.forEach((l) => l());
}

export function clearCart() {
  localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function useCart(): Record<string, number> {
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => {
      const next = localStorage.getItem(KEY) ?? "{}";
      if (next !== cache) cache = next;
      return cache;
    },
    () => "{}",
  );
  return JSON.parse(raw) as Record<string, number>;
}

export function subtotal(cart: Record<string, number>): number {
  return PRODUCTS.reduce((sum, p) => sum + (cart[p.id] ?? 0) * p.price, 0);
}

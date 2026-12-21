"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { subtotal, useCart, clearCart } from "../cart-store";

const SHIPPING = 12.95;

export default function Checkout() {
  const cart = useCart();
  const router = useRouter();
  const [placing, setPlacing] = useState(false);
  const sub = subtotal(cart);

  async function place(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPlacing(true);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const res = await fetch("/api/shop/order", { method: "POST", body: JSON.stringify({ ...data, cart }) });
      // Planted bug: a failed order never leaves the spinning state.
      if (!res.ok) return;
      clearCart();
      router.push("/shop/done");
    } catch {
      // swallowed, like the real thing
    }
  }

  return (
    <section className="max-w-xl">
      <h1 className="text-3xl font-bold">Checkout</h1>
      <form onSubmit={place} className="mt-6 space-y-4">
        <Field name="name" label="Full name" />
        <Field name="email" label="Email" type="email" />
        <Field name="address" label="Street address" />
        <div className="grid grid-cols-2 gap-3">
          <Field name="city" label="City" />
          <Field name="postcode" label="ZIP" />
        </div>
        <Field name="card" label="Card number" placeholder="Demo store: any number works" />
        <div className="rounded-lg bg-white p-4 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>${sub.toFixed(2)}</span>
          </div>
          {/* Planted bug: shipping appears only here, at the last step. */}
          <div className="flex justify-between">
            <span>Shipping</span>
            <span>${SHIPPING.toFixed(2)}</span>
          </div>
          <div className="mt-2 flex justify-between border-t border-[#e4dcd2] pt-2 text-base font-bold">
            <span>Total</span>
            <span>${(sub + SHIPPING).toFixed(2)}</span>
          </div>
        </div>
        <button disabled={placing} className="flex w-full items-center justify-center gap-2 rounded bg-[#c8553d] py-3 font-bold text-white">
          {placing && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />}
          {placing ? "Placing order…" : "Place order"}
        </button>
      </form>
    </section>
  );
}

function Field({ name, label, type = "text", placeholder }: { name: string; label: string; type?: string; placeholder?: string }) {
  return (
    <label className="block text-sm">
      {label}
      <input name={name} type={type} required placeholder={placeholder} className="mt-1 w-full rounded border border-[#d8cfc4] bg-white px-3 py-2 text-base" />
    </label>
  );
}

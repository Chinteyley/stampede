"use client";
import Link from "next/link";
import { PRODUCTS, subtotal, useCart } from "../cart-store";

export default function Cart() {
  const cart = useCart();
  const lines = PRODUCTS.filter((p) => cart[p.id]);
  return (
    <section>
      <h1 className="text-3xl font-bold">Your basket</h1>
      {lines.length === 0 ? (
        <p className="mt-4 text-[#6b625a]">
          Empty for now. <Link href="/shop" className="underline">Keep browsing</Link>
        </p>
      ) : (
        <>
          <ul className="mt-6 divide-y divide-[#e4dcd2] rounded-lg bg-white">
            {lines.map((p) => (
              <li key={p.id} className="flex items-center justify-between px-4 py-3">
                <span>
                  {p.name} × {cart[p.id]}
                </span>
                <span className="font-bold">${p.price * cart[p.id]}</span>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex items-center justify-end gap-6">
            <span className="text-lg">
              Subtotal <b>${subtotal(cart)}</b>
            </span>
            {/* Planted bug: the only way forward is an unlabeled arrow. */}
            <Link href="/shop/checkout" className="rounded-full bg-[#c8553d] px-5 py-3 text-xl text-white">
              →
            </Link>
          </div>
        </>
      )}
    </section>
  );
}

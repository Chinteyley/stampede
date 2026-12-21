// Snowdrift Supply is Stampede's demo target: a small, plausible store with
// a handful of real-world UX bugs planted on purpose for the crowd to find.
import type { Metadata } from "next";
import { ShopHeader, PromoBanner } from "./chrome";

export const metadata: Metadata = { title: "Snowdrift Supply Co. — cozy goods for cold days" };

export default function ShopLayout({ children }: LayoutProps<"/shop">) {
  return (
    <div className="min-h-screen bg-[#f7f3ee] text-[#2b2622]" style={{ colorScheme: "light", fontFamily: "Georgia, serif" }}>
      <ShopHeader />
      <main className="mx-auto max-w-5xl px-5 pb-48 pt-8">{children}</main>
      <PromoBanner />
    </div>
  );
}

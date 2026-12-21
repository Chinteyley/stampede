import type { MetadataRoute } from "next";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://stampede-sooty.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/shop", "/shop/cart", "/shop/checkout", "/shop/team"].map((path) => ({ url: `${BASE}${path}` }));
}

import Link from "next/link";

export default function Done() {
  return (
    <section className="py-10 text-center">
      <h1 className="text-4xl font-bold">Order placed. Stay cozy.</h1>
      <p className="mt-3 text-[#6b625a]">A confirmation is on its way to your inbox.</p>
      <Link href="/shop" className="mt-6 inline-block underline">
        Back to the shop
      </Link>
    </section>
  );
}

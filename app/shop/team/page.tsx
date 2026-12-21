export default function Team() {
  return (
    <section className="max-w-xl">
      <h1 className="text-3xl font-bold">Team &amp; bulk orders</h1>
      {/* Planted bug: no prices, no tiers, just a form. */}
      <p className="mt-3 text-[#6b625a]">
        Gifting for your whole team? We&apos;d love to help. Tell us a little about your company and a member of our team will be
        in touch within 5–7 business days.
      </p>
      <form className="mt-6 space-y-4">
        {["Company", "Your name", "Work email", "Team size", "How did you hear about us?"].map((f) => (
          <label key={f} className="block text-sm">
            {f}
            <input className="mt-1 w-full rounded border border-[#d8cfc4] bg-white px-3 py-2 text-base" />
          </label>
        ))}
        <button type="button" className="w-full rounded bg-[#2b2622] py-3 font-bold text-white">
          Contact sales
        </button>
      </form>
    </section>
  );
}

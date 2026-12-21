// Demo store order endpoint. Planted bug: an "ASCII only" name check that
// throws on anything else (accents, umlauts, emoji) and returns a 500.
export async function POST(req: Request) {
  const body = (await req.json()) as { name?: string };
  const name = body.name ?? "";
  if (!/^[\x20-\x7e]*$/.test(name)) {
    return new Response(JSON.stringify({ error: "InvalidCharacterError: name failed legacy encoding" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }
  return Response.json({ ok: true, order: `SD-${Math.floor(Math.random() * 90000 + 10000)}` });
}

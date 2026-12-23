import { isnadOf } from "@/lib/isnad";

// Open to signed-out readers, like the hadith pages and published articles that
// show it. The answer is public data and the same for everyone, so it is cached.
export async function GET(request: Request) {
  const asked = new URL(request.url).searchParams;
  const isnad = isnadOf(asked.get("ids") ?? undefined, asked.get("of")?.slice(0, 300));
  if (!isnad) return Response.json({ message: "Not found" }, { status: 404 });

  const base = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL;
  if (!base) return Response.json({ message: "backend is not configured" }, { status: 500 });

  const query = new URLSearchParams({ ids: isnad.id, ...(isnad.of && { of: isnad.of }) });
  const upstream = await fetch(`${base.replace(/\/$/, "")}/isnad?${query}`, {
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (upstream?.status === 404) return Response.json({ message: "Not found" }, { status: 404 });
  if (!upstream?.ok) return Response.json({ message: "backend error" }, { status: 502 });
  return Response.json(await upstream.json(), {
    headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
  });
}

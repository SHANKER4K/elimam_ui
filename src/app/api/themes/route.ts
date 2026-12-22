import { getAllThemes } from "@/lib/themes";

export const dynamic = "force-static"; // seeded data, same freshness as the /themes page

// GET /api/themes — names of the published themes, for the ⌘K palette.
export async function GET() {
  const themes = await getAllThemes();
  return Response.json(themes.map(({ slug, nameAr }) => ({ slug, nameAr })));
}

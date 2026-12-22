import Link from "next/link";
import { getAllThemes } from "@/lib/themes";
import { cn } from "@/lib/utils";

export const metadata = {
  title: "المواضيع",
  description: "تصفح المواضيع الإسلامية المتنوعة مع نصوص من القرآن الكريم والسنة النبوية.",
};

export default async function ThemesPage() {
  const themes = await getAllThemes();

  if (themes.length === 0) {
    return <p className="py-24 text-center text-muted-foreground">لا توجد مواضيع متاحة حالياً</p>;
  }

  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {themes.map((theme, index) => (
        <li key={theme.id} className={cn(index === 0 && themes.length >= 4 && "lg:col-span-2")}>
          <Link
            href={`/themes/${theme.slug}`}
            className="block h-full rounded-xl border border-transparent p-6 transition-colors duration-150 hover:border-border hover:bg-muted"
          >
            <h2 className="mb-2 text-xl font-bold">{theme.nameAr}</h2>
            {theme.description && (
              <p className="line-clamp-2 text-sm text-muted-foreground">{theme.description}</p>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

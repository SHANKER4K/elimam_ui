// Pages the ⌘K palette can jump to. No React, so it tests under `bun test`.
export type PalettePage = {
  href: string;
  label: string;
  aliases: string;
  private?: boolean;
};

export const PALETTE_PAGES: PalettePage[] = [
  { href: "/", label: "محادثة جديدة", aliases: "chat new" },
  { href: "/quran", label: "القرآن", aliases: "quran" },
  { href: "/hadith", label: "الحديث", aliases: "hadith" },
  { href: "/themes", label: "المواضيع", aliases: "themes topics" },
  { href: "/search", label: "البحث المتقدم", aliases: "search" },
  { href: "/notes", label: "ملاحظاتي", aliases: "notes" },
  { href: "/favorites", label: "المفضلة", aliases: "favorites" },
  { href: "/about", label: "عن المنصة", aliases: "about" },
  { href: "/settings/account", label: "الحساب", aliases: "account settings", private: true },
  { href: "/settings/providers", label: "المزوّدون", aliases: "providers keys", private: true },
];

// Drop tashkeel/tatweel and fold alef, so "القران" finds "القرآن".
function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .trim();
}

export function matchPages(query: string, signedIn: boolean): PalettePage[] {
  const q = fold(query);
  return PALETTE_PAGES.filter(
    (p) => (signedIn || !p.private) && fold(`${p.label} ${p.aliases}`).includes(q),
  );
}

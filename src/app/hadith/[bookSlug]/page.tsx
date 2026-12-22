import type { Metadata } from "next";
import { getBookBySlug, getChaptersByBookSlug } from "@/lib/hadith";
import { notFound } from "next/navigation";
import { ReaderNav } from "@/components/breadcrumbs";
import { SITE_URL, SITE_NAME } from "@/lib/seo";
import { ChapterCards } from "./chapter-cards";

interface HadithBookPageProps {
  params: Promise<{ bookSlug: string }>;
}

export async function generateMetadata({
  params,
}: HadithBookPageProps): Promise<Metadata> {
  const { bookSlug } = await params;
  const [book] = await getBookBySlug(bookSlug);
  if (!book) return { title: "كتاب غير موجود" };

  return {
    title: `${book.nameAr} - الأحاديث النبوية`,
    description: `${book.nameEn} - مجموعة أحاديث نبوية موثقة.`,
    openGraph: {
      title: `${book.nameAr} - الأحاديث النبوية | ${SITE_NAME}`,
      description: `${book.nameEn} - مجموعة أحاديث نبوية موثقة.`,
      url: `${SITE_URL}/hadith/${book.slug}`,
    },
  };
}

export default async function HadithBookPage({
  params,
}: HadithBookPageProps) {
  const { bookSlug } = await params;

  const [book] = await getBookBySlug(bookSlug);
  if (!book) notFound();

  const chapters = await getChaptersByBookSlug(bookSlug);

  return (
    <main className="flex-1 container mx-auto px-4 py-8">
      <ReaderNav items={[{ label: book.nameAr }]} />

      <div className="text-center mb-8">
        <h1 className="text-[2rem] leading-snug font-bold">{book.nameAr}</h1>
      </div>

      <ChapterCards
        bookSlug={bookSlug}
        chapters={chapters.map((c) => ({
          id: c.id,
          order: c.order,
          nameAr: c.nameAr,
          nameEn: c.nameEn ?? "",
          hadithCount: c.hadithCount,
        }))}
      />
    </main>
  );
}

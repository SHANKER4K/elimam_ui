import { AddTheme, ThemeTabs } from "./tabs";

export default function ThemesLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[2rem] leading-snug font-bold">المواضيع</h1>
          <p className="mt-2 text-muted-foreground">
            مواضيع وبحوث ومقالات تستشهد بالقرآن الكريم والسنة النبوية
          </p>
        </div>
        <AddTheme />
      </div>
      <ThemeTabs />
      {children}
    </main>
  );
}

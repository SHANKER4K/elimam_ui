import type { Metadata } from "next";
import { Amiri, Amiri_Quran, Tajawal } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { DirectionProvider } from "@/components/ui/direction";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AppSidebar, MobileTopbar } from "@/components/app-sidebar";
import { CommandPalette } from "@/components/command-palette";
import { ReadingProgressProvider } from "@/lib/reading-progress";
import { FavoritesProvider } from "@/lib/use-favorites";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Providers } from "@/components/providers";

const tajawal = Tajawal({
  variable: "--font-tajawal",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "700"],
});

// Hadith, athar, tafsir and other quoted text. The Quran keeps Amiri Quran.
const amiri = Amiri({
  variable: "--font-amiri",
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
});

const amiriQuran = Amiri_Quran({
  variable: "--font-amiri-quran",
  subsets: ["arabic", "latin"],
  weight: "400",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://shkislam.vercel.app"),
  title: {
    template: "%s | Elimam",
    default: "Elimam - مساحة بحث موثّقة",
  },
  description:
    "Specialized Islamic web platform targeted at Da'iyahs (preachers), Khateebs (speakers), and students of Islamic knowledge.",
  robots: {
    index: true,
    follow: true,
  },
  keywords: [
    "Elimam",
    "Islamic platform",
    "Da'iyahs",
    "Khateebs",
    "Islamic knowledge",
    "Arabic content",
    "hadiths",
    "quran",
  ],
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
    other: [
      {
        url: "/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        url: "/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  },
  verification: {
    google: "fgXIud_IWt2XmIdXE9hXYw7ThvGhOPvJu5LkIkoNGOM",
  },
  openGraph: {
    title: "Elimam",
    description:
      "Specialized Islamic web platform targeted at Da'iyahs (preachers), Khateebs (speakers), and students of Islamic knowledge.",
    images: ["/assets/logo.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={cn(
        "h-full",
        "antialiased",
        tajawal.variable,
        amiri.variable,
        amiriQuran.variable,
        "font-sans",
      )}
    >
      <body className="min-h-full flex flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              name: "Elimam",
              url: "https://shkislam.vercel.app",
              logo: "https://shkislam.vercel.app/assets/logo.png",
              description:
                "Specialized Islamic web platform targeted at Da'iyahs, Khateebs, and students of Islamic knowledge.",
            }),
          }}
        />
        <DirectionProvider dir="rtl">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <Providers>
            <ReadingProgressProvider>
              <FavoritesProvider>
                {/* 17rem = the design's 272px sidebar */}
                <SidebarProvider defaultOpen={false} style={{ "--sidebar-width": "17rem" } as React.CSSProperties}>
                  <TooltipProvider>
                    <AppSidebar />
                    {/* closed: keep page content clear of the floating sidebar button */}
                    <SidebarInset className="transition-[padding] duration-200 ease-linear md:peer-data-[state=collapsed]:ps-12">
                      <MobileTopbar />
                      {children}
                    </SidebarInset>
                    <CommandPalette />
                  </TooltipProvider>
                  <Toaster position="top-center" dir="rtl" toastOptions={{ className: "font-sans!" }} />
                </SidebarProvider>
              </FavoritesProvider>
            </ReadingProgressProvider>
          </Providers>
        </ThemeProvider>
        </DirectionProvider>
      </body>
    </html>
  );
}

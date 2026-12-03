import type { Metadata } from "next";
import { Amiri_Quran, Noto_Kufi_Arabic, Noto_Sans_Arabic } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  SidebarProvider,
  SidebarInset,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ReadingProgressProvider } from "@/lib/reading-progress";
import { FavoritesProvider } from "@/lib/use-favorites";
import "./globals.css";
import { cn } from "@/lib/utils";
import { Providers } from "@/components/providers";

const notoSans = Noto_Sans_Arabic({
  variable: "--font-noto-sans",
  subsets: ["arabic", "latin"],
});

const notoKufi = Noto_Kufi_Arabic({
  variable: "--font-noto-kufi",
  subsets: ["arabic", "latin"],
  weight: "700",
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
        notoSans.variable,
        notoKufi.variable,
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
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
          <Providers>
            <ReadingProgressProvider>
              <FavoritesProvider>
                <SidebarProvider>
                  <TooltipProvider>
                    <AppSidebar />
                    <SidebarInset>
                      {/* Mobile-only trigger — the in-sidebar trigger is unreachable
                        when the Sheet is closed */}
                      <SidebarTrigger className="fixed top-3 right-3 z-40 md:hidden rounded-lg border border-input bg-background/80 backdrop-blur" />
                      {children}
                    </SidebarInset>
                  </TooltipProvider>
                  <Toaster position="top-center" dir="rtl" />
                </SidebarProvider>
              </FavoritesProvider>
            </ReadingProgressProvider>
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}

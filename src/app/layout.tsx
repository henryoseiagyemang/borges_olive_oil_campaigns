import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { ThemeProvider } from "@/components/shared/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { Celebration } from "@/components/motion/celebration";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin"], axes: ["opsz", "SOFT"] });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Borges Campaigns", template: "%s · Borges Campaigns" },
  description: "Join Borges creative campaigns: share your photos and videos for each weekly theme and vote for your favourites.",
  icons: { icon: "/brand/borges-logo.jpg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffcc00" },
    { media: "(prefers-color-scheme: dark)", color: "#15130e" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${fraunces.variable} ${jakarta.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <ThemeProvider>
          <TooltipProvider delayDuration={300} skipDelayDuration={400}>
            {children}
            <Toaster richColors position="top-center" />
            <Celebration />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

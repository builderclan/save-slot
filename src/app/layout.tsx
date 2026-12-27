import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/layout/navbar";
import { CalendarProvider } from "@/context/calendar-context";
import { AuthProvider } from "@/context/auth-context";
import { ToastProvider } from "@/components/ui/toast-provider";
import { campusConfig } from "@/lib/config/campus";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: `SaveSlot • Campus Events & Scheduling • ${campusConfig.shortName}`,
  description:
    `Official centralized student notice board and conflict-free event scheduling platform for ${campusConfig.name} (${campusConfig.shortName}).`,
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/site.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="min-h-screen flex flex-col bg-white text-slate-800 selection:bg-indigo-100 selection:text-indigo-900 font-sans"
        suppressHydrationWarning
      >
        <AuthProvider>
          <ToastProvider>
            <CalendarProvider>
              <Navbar />
              <main className="flex-1 w-full flex flex-col min-h-0">{children}</main>
            </CalendarProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}

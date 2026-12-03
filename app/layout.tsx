import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import "mapbox-gl/dist/mapbox-gl.css";
import { siteUrl } from "@/lib/metadata";
import { defaultLocale } from "@/lib/i18n";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang={defaultLocale}>
      <head>
        {/* Font a runtime: evita il crash di next/font/google in build su Vercel */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Caveat:wght@400;600&family=Cormorant+Garamond:wght@400;500;600;700&family=DM+Sans:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans">
        {children}
        {/* Portal per lightbox polaroid (sopra tutto il layout, stacking affidabile) */}
        <div id="lightbox-root" />
        <Analytics />
      </body>
    </html>
  );
}

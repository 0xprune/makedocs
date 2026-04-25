import type { Metadata } from "next";
import { Manrope, Sora } from "next/font/google";
import { themeInitializerScript } from "@/components/theme-toggle";
import "./globals.css";

const headingFont = Sora({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const bodyFont = Manrope({
  variable: "--font-body",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "LENIEKY",
  description: "Professional document tools for conversion, compression, merge, and generation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${headingFont.variable} ${bodyFont.variable}`}
    >
      <body>
        <script dangerouslySetInnerHTML={{ __html: themeInitializerScript }} />
        {children}
      </body>
    </html>
  );
}

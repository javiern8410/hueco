import type { Metadata, Viewport } from "next";
import { Funnel_Display, Funnel_Sans } from "next/font/google";
import { product } from "@/config/product";
import { themeScript } from "@/lib/theme";
import "./globals.css";

// next/font downloads the fonts at build time and serves them from our domain:
// no request to Google from the visitor's browser.
const funnelSans = Funnel_Sans({
  variable: "--font-funnel-sans",
  subsets: ["latin"],
});
const funnelDisplay = Funnel_Display({
  variable: "--font-funnel-display",
  subsets: ["latin"],
  weight: ["700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  ),
  title: {
    default: `${product.name} · ${product.tagline}`,
    template: `%s · ${product.name}`,
  },
  description:
    "Agenda online para pequeños negocios: tus clientes reservan solos en tu página, con tus horarios y tu marca.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f8fc" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1129" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is set by themeScript before React loads, hence the warning opt-out.
    <html
      lang="es"
      className={`${funnelSans.variable} ${funnelDisplay.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script
          // Static string from our code; it must run before the first paint.
          // biome-ignore lint/security/noDangerouslySetInnerHtml: no user input
          dangerouslySetInnerHTML={{ __html: themeScript }}
        />
      </head>
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}

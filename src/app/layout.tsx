import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/lexend/300.css";
import "@fontsource/lexend/700.css";
import "./globals.css";
import "./components.css";
import "./forms.css";
import "./ops.css";
import "./shop.css";
import "./find.css";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Pressure Point Procurement | Laser Cutting Across Canada",
    template: "%s | Pressure Point Procurement",
  },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    locale: "en_CA",
    siteName: site.name,
    url: site.url,
    title: "Pressure Point Procurement | Laser-cut parts, quoted and delivered across Canada",
    description: site.description,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Pressure Point Procurement: laser-cut parts, quoted and delivered." }],
  },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#f1efe9", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA">
      <body>{children}</body>
    </html>
  );
}

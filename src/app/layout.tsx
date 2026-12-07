import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./globals.css";
import "./components.css";
import "./forms.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { site, serviceArea } from "@/lib/site";
import { capabilities } from "@/lib/capabilities";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "JP Fehr | Custom Fabrication, Laser Cutting & Machining in Southern Ontario",
    template: "%s | JP Fehr",
  },
  description: site.description,
  applicationName: "JP Fehr",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_CA",
    siteName: "JP Fehr",
    url: site.url,
    title: "JP Fehr | Custom parts and fabrication from Southern Ontario shops",
    description: site.description,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "JP Fehr: Send the drawing. We'll get it built." }],
  },
  twitter: { card: "summary_large_image" },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f1efe9",
  width: "device-width",
  initialScale: 1,
};

const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  "@id": `${site.url}/#org`,
  name: site.name,
  url: site.url,
  email: site.email,
  ...(site.phone ? { telephone: site.phone } : {}),
  description: site.description,
  logo: `${site.url}/icon.svg`,
  image: `${site.url}/og.png`,
  address: {
    "@type": "PostalAddress",
    ...(site.locality ? { addressLocality: site.locality } : {}),
    addressRegion: "ON",
    addressCountry: "CA",
  },
  areaServed: [
    { "@type": "AdministrativeArea", name: "Southern Ontario" },
    ...serviceArea.map((c) => ({ "@type": "City", name: `${c}, Ontario` })),
  ],
  knowsAbout: capabilities.map((c) => c.title),
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Manufacturing services",
    itemListElement: capabilities.map((c) => ({
      "@type": "Offer",
      itemOffered: { "@type": "Service", name: c.title, url: `${site.url}/capabilities/${c.slug}` },
    })),
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA">
      <body>
        <a href="#main" className="skip">Skip to content</a>
        <Header />
        <main id="main">{children}</main>
        <Footer />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
      </body>
    </html>
  );
}

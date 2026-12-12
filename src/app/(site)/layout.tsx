import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { FindWidget } from "@/components/FindWidget";
import { site, serviceArea } from "@/lib/site";
import { activeCapabilities } from "@/lib/capabilities";

const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  "@id": `${site.url}/#org`,
  name: site.name,
  alternateName: site.shortName,
  url: site.url,
  email: site.email,
  ...(site.phone ? { telephone: site.phone } : {}),
  description: site.description,
  logo: `${site.url}/logo.svg`,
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
  knowsAbout: ["Laser cutting", "Sheet metal", "Plate cutting", "DXF", ...activeCapabilities.map((c) => c.title)],
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Manufacturing services",
    itemListElement: activeCapabilities.map((c) => ({
      "@type": "Offer",
      itemOffered: { "@type": "Service", name: c.title, url: `${site.url}/${c.slug}` },
    })),
  },
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <Footer />
      <FindWidget />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }} />
    </>
  );
}

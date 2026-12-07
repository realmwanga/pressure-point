import type { MetadataRoute } from "next";
import { capabilities } from "@/lib/capabilities";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const page = (path: string, priority: number) => ({ url: `${site.url}${path}`, lastModified: now, priority });
  return [
    page("", 1),
    page("/rfq", 0.9),
    page("/capabilities", 0.9),
    ...capabilities.map((c) => page(`/capabilities/${c.slug}`, 0.8)),
    page("/how-it-works", 0.7),
    page("/shops", 0.6),
    page("/about", 0.5),
    page("/privacy", 0.2),
  ];
}

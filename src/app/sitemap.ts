import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const page = (path: string, priority: number) => ({ url: `${site.url}${path}`, lastModified: now, priority });
  return [
    page("", 1),
    page("/laser-cutting", 0.9),
    page("/rfq", 0.9),
    page("/how-it-works", 0.7),
    page("/partners", 0.6),
    page("/about", 0.5),
    page("/privacy", 0.2),
  ];
}

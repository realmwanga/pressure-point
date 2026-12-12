/** Makes the CRM installable as an app (iPhone home screen, Mac dock, Windows Start menu). */
export const dynamic = "force-static";

export function GET() {
  return Response.json(
    {
      id: "/ops",
      name: "Pressure Point CRM",
      short_name: "PP CRM",
      description: "Jobs, shops and quotes for the Pressure Point team.",
      start_url: "/ops",
      scope: "/ops",
      display: "standalone",
      background_color: "#02192b",
      theme_color: "#02192b",
      icons: [
        { src: "/crm-icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/crm-icons/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/crm-icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
      shortcuts: [
        { name: "Pipeline", url: "/ops" },
        { name: "Shops", url: "/ops/shops" },
        { name: "Ask FIND", url: "/ops/find" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } },
  );
}

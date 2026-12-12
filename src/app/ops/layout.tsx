import type { Metadata, Viewport } from "next";
import { CrmApp } from "@/components/ops/CrmApp";

export const metadata: Metadata = {
  manifest: "/ops/manifest.webmanifest",
  applicationName: "Pressure Point CRM",
  appleWebApp: { capable: true, title: "PP CRM", statusBarStyle: "black-translucent" },
  icons: { apple: "/crm-icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#02192b", viewportFit: "cover" };

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <CrmApp />
    </>
  );
}

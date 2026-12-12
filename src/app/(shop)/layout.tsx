import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Phone-first shell for everything a shop touches. Each page draws its own top bar. */
export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return <div className="sx">{children}</div>;
}

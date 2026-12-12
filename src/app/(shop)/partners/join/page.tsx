import type { Metadata } from "next";
import { JoinWizard } from "@/components/shop/JoinWizard";
import { ShopFoot, ShopTop } from "@/components/shop/ShopTop";

export const metadata: Metadata = {
  title: "Sign up your laser shop",
  description: "Get laser cutting jobs sent to your shop by text. One price per job, no invoices, paid in 7 days.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/partners/join" },
};

export default function Join() {
  return (
    <>
      <ShopTop who="Shop sign-up" />
      <main className="sx__main"><JoinWizard /></main>
      <ShopFoot />
    </>
  );
}

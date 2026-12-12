import { notFound } from "next/navigation";
import { JoinWizard } from "@/components/shop/JoinWizard";
import { ShopFoot, ShopTop } from "@/components/shop/ShopTop";
import { BEDS } from "@/lib/shop-profile";
import { shopHomeByToken } from "@/lib/shops";

export const metadata = { title: "Change your details" };

export default async function EditShop({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await shopHomeByToken(token);
  if (!d) notFound();
  const s = d.shop;
  return (
    <>
      <ShopTop who={s.name} home={`/shop/${token}`} />
      <main className="sx__main">
        <JoinWizard
          token={token}
          initial={{
            company: s.name, city: s.city ?? "", contactName: s.contactName, phone: s.phone ?? "", email: s.email,
            laserType: s.laser?.type ?? "", laserKw: s.laser?.kw ?? "",
            laserBed: BEDS.some((b) => b.label === s.laser?.bed) ? s.laser!.bed : "", laserMore: s.laser?.more ?? "",
            maxThickness: s.maxThickness, extras: s.extras, stock: s.stock ?? "", hours: s.hours ?? "",
            turnaround: s.turnaround ?? "", delivers: s.delivers ?? "", payoutMethod: s.payoutMethod ?? "",
            payoutTo: s.payoutTo ?? "", legalName: s.legalName ?? "", hstNumber: s.hstNumber ?? "",
          }}
        />
      </main>
      <ShopFoot />
    </>
  );
}

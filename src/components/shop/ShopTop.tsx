import Link from "next/link";
import { Logo } from "@/components/Logo";
import { site } from "@/lib/site";

export function ShopTop({ who, home }: { who?: string; home?: string }) {
  return (
    <header className="sx__top">
      <Link href={home ?? "/"} aria-label={home ? "Your shop page" : `${site.name} home`} style={{ textDecoration: "none" }}><Logo /></Link>
      {who && <span className="sx__who">{who}</span>}
    </header>
  );
}

export function ShopFoot() {
  return (
    <footer className="sx__foot">
      Questions? <a href={`mailto:${site.email}`}>{site.email}</a>{site.phone && <> · <a href={`tel:${site.phone}`}>{site.phone}</a></>}
    </footer>
  );
}

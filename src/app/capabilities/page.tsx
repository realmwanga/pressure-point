import type { Metadata } from "next";
import Link from "next/link";
import { CapsGrid } from "@/components/Sections";
import { Arrow } from "@/components/Icons";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Capabilities: Machining, Laser Cutting, Welding & Fabrication",
  description: `CNC machining, laser cutting, forming, welding, fabrication, painting, wood products and equipment design-build, sourced from vetted shops across ${site.region}.`,
  alternates: { canonical: "/capabilities" },
};

export default function CapabilitiesPage() {
  return (
    <>
      <section className="phead grid-paper">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Capabilities</span></nav>
          <h1 className="h1">Eight processes. One supplier.</h1>
          <p className="lead">
            We don&rsquo;t own the machines. We know which {site.region} shops run them well, which have capacity this month,
            and which hold the certifications your job needs. Pick a process to see what to send.
          </p>
        </div>
      </section>
      <section className="section section--tight">
        <div className="wrap">
          <CapsGrid />
          <div className="band" style={{ marginTop: 64 }}>
            <p className="lead" style={{ margin: 0 }}>
              Job crosses several processes? That&rsquo;s the normal case. Send the whole package and we&rsquo;ll quote the full routing as one job.
            </p>
            <Link href="/rfq" className="btn btn--accent">Request a quote <Arrow /></Link>
          </div>
        </div>
      </section>
    </>
  );
}

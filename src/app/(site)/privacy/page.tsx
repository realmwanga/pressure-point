import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy & Confidentiality",
  description: "How Pressure Point handles your contact details, drawings and CAD files.",
  alternates: { canonical: "/privacy" },
};

export default function Privacy() {
  return (
    <>
      <section className="phead">
        <div className="wrap">
          <nav className="crumbs" aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><span>Privacy</span></nav>
          <h1 className="h1">Privacy &amp; confidentiality</h1>
        </div>
      </section>
      <section className="section section--tight">
        <div className="wrap prose" style={{ maxWidth: 820 }}>
          <h2 className="h3">What we collect</h2>
          <p>When you send an RFQ or shop application we collect the contact details you give us, the information in the form, and any files you upload.</p>
          <h2 className="h3" style={{ marginTop: 32 }}>How we use it</h2>
          <p>We use it to review your request, prepare a quote, place and manage the work, and contact you about it. We don&rsquo;t sell your information or add you to marketing lists.</p>
          <h2 className="h3" style={{ marginTop: 32 }}>Your drawings and files</h2>
          <p>Uploaded files are stored in private storage and are not publicly accessible. We share drawings only with the shops we ask to quote or make your parts, and only for that purpose. We don&rsquo;t pass your company or contact details to those shops. If you need an NDA in place before sharing anything, select that option on the RFQ and we&rsquo;ll arrange it first.</p>
          <h2 className="h3" style={{ marginTop: 32 }}>Service providers</h2>
          <p>We use reputable service providers to host this site, store files and records, and send email. They process data on our behalf, and some may store it outside Canada.</p>
          <h2 className="h3" style={{ marginTop: 32 }}>Your rights</h2>
          <p>You can ask to see, correct or delete the information we hold about you, consistent with Canada&rsquo;s privacy law (PIPEDA). Email <a href={`mailto:${site.email}`}>{site.email}</a>.</p>
          <p className="muted" style={{ marginTop: 32 }}>Last updated: December 2026</p>
        </div>
      </section>
    </>
  );
}

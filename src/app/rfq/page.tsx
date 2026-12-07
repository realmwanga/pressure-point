import type { Metadata } from "next";
import { RfqForm } from "@/components/RfqForm";
import { capabilities } from "@/lib/capabilities";
import { uploadMode } from "@/lib/files";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Request a Quote",
  description: `Upload STEP, IGES, SLDPRT, DXF, DWG or PDF files and get one quote for machining, laser cutting, forming, welding and finishing in ${site.region}.`,
  alternates: { canonical: "/rfq" },
};

export default async function RfqPage({ searchParams }: { searchParams: Promise<{ process?: string }> }) {
  const { process: p } = await searchParams;
  const initial = capabilities.some((c) => c.slug === p) ? p : undefined;
  return (
    <>
      <section className="phead grid-paper">
        <div className="wrap">
          <p className="label label--rule"><b>RFQ</b> Request for quote</p>
          <h1 className="h1">Send us the job.</h1>
          <p className="lead">
            Six short sections. The more complete the package, the faster and tighter the quote. Our target is{" "}
            {site.quoteTurnaround} for a complete request.
          </p>
        </div>
      </section>
      <section className="section section--tight">
        <div className="wrap">
          <RfqForm mode={uploadMode()} initialProcess={initial} />
        </div>
      </section>
    </>
  );
}

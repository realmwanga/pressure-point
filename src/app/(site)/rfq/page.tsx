import type { Metadata } from "next";
import { AskFindButton } from "@/components/FindWidget";
import { RfqForm } from "@/components/RfqForm";
import { uploadMode } from "@/lib/files";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Get a Laser Cutting Quote",
  description: `Send a file, or just describe the part, and get one firm laser cutting quote. Shipping across Canada.`,
  alternates: { canonical: "/rfq" },
};

export const dynamic = "force-dynamic";

export default function RfqPage() {
  return (
    <>
      <section className="phead grid-paper">
        <div className="wrap">
          <p className="label label--rule"><b>RFQ</b> Laser cutting quote</p>
          <h1 className="h1">Send us your file.</h1>
          <p className="lead">
            Have a file? Add it. No file yet? Describe it and our SolidWorks designer can draw it for you. We promise a firm quote in{" "}
            {site.quoteTurnaround} for a complete request.
          </p>
          <p className="hint" style={{ marginTop: 12 }}>
            Only have a sketch, a photo or a broken part?{" "}
            <AskFindButton className="link-btn" prompt="I only have a sketch or photo of the part. What do you need from me?">Ask FIND</AskFindButton>{" "}
            and it&rsquo;ll fill this in with you.
          </p>
        </div>
      </section>
      <section className="section section--tight">
        <div className="wrap">
          <RfqForm mode={uploadMode()} />
        </div>
      </section>
    </>
  );
}

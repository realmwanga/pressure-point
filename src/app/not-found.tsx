import Link from "next/link";

export default function NotFound() {
  return (
    <section className="phead grid-paper" style={{ minHeight: "60vh" }}>
      <div className="wrap">
        <p className="label label--rule"><b>404</b> Part not found</p>
        <h1 className="h1">This drawing doesn&rsquo;t exist.</h1>
        <p className="lead">The page may have moved. Try the home page, or send us an RFQ.</p>
        <div className="btn-row" style={{ marginTop: 32 }}>
          <Link href="/" className="btn">Home</Link>
          <Link href="/rfq" className="btn btn--accent">Request a quote</Link>
        </div>
      </div>
    </section>
  );
}

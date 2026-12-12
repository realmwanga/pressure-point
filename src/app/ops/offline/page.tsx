export const metadata = { title: "Offline" };

/** Shown by the CRM app when there's no connection and the page wasn't opened before. */
export default function Offline() {
  return (
    <div className="ops-offline">
      <p className="olabel">No connection</p>
      <h1>You&rsquo;re offline.</h1>
      <p>This page hasn&rsquo;t been opened on this device yet, so there&rsquo;s no saved copy. Pages you&rsquo;ve opened before still work: try the pipeline or shops.</p>
      <p><a href="/ops">Pipeline</a> · <a href="/ops/shops">Shops</a></p>
    </div>
  );
}

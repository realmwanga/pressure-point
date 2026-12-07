const s = { stroke: "currentColor", strokeWidth: 1.5, fill: "none" } as const;
const a = { stroke: "var(--accent)", strokeWidth: 1.5, fill: "none" } as const;

const glyphs: Record<string, React.ReactNode> = {
  "cnc-machining": (
    <>
      <path {...s} d="M17 4h6v6h-6zM18.5 10v12M21.5 10v12M18.5 13l3 2M18.5 17l3 2M18.5 21l3 1" />
      <path {...s} d="M5 30h30v6H5z" />
      <path {...a} d="M17 27c1-2 5-2 6 0M14 26l-2-2M26 26l2-2" />
    </>
  ),
  "laser-cutting": (
    <>
      <path {...s} d="M16 4h8v8l-4 3-4-3z" />
      <path {...a} d="M20 15v13" strokeDasharray="2 2" />
      <path {...s} d="M4 30l8-4h24l-8 4z" />
      <path {...a} d="M14 28h12" />
      <circle cx="20" cy="28" r="1.6" fill="var(--accent)" />
    </>
  ),
  "forming-bending": (
    <>
      <path {...s} d="M6 34V18a6 6 0 0 1 6-6h22" />
      <path {...s} d="M10 34V18a2 2 0 0 1 2-2h22" />
      <path {...a} d="M12 12a6 6 0 0 0-6 6" strokeDasharray="1.5 2" />
      <path {...a} d="M22 22l-6-6M16 21v-5h5" />
    </>
  ),
  "welding": (
    <>
      <path {...s} d="M4 30h32M20 30V8" />
      <path {...s} d="M4 34h32" />
      <path {...a} d="M20 24l-6 6h6zM20 24l6 6h-6z" />
      <path {...s} d="M27 6l5 5M30 4l2 2" />
    </>
  ),
  "metal-fabrication": (
    <>
      <path {...s} d="M5 34h30M8 34V12h24v22M8 12l12 10 12-10M8 34l12-12 12 12" />
      <path {...a} d="M5 8h30M5 6v4M35 6v4" />
    </>
  ),
  "painting-finishing": (
    <>
      <path {...s} d="M6 10h12v8H6zM10 18v14M14 18v4" />
      <path {...a} d="M18 13l16-6M18 14h17M18 15l16 6" strokeDasharray="1.5 2.5" />
      <path {...s} d="M24 26h12v8H24z" />
    </>
  ),
  "wood-products": (
    <>
      <path {...s} d="M4 12h32v16H4z" />
      <path {...s} d="M4 17c8 2 12-3 20 0s8 1 12 0M4 23c6-2 12 3 18 0s10-1 14 1" />
      <path {...a} d="M4 32h32M4 30v4M36 30v4" />
    </>
  ),
  "equipment-design-build": (
    <>
      <circle {...s} cx="16" cy="20" r="7" />
      <circle {...s} cx="16" cy="20" r="2.5" />
      <path {...s} d="M16 9v3M16 28v3M5 20h3M24 20h3M8.2 12.2l2.1 2.1M21.7 25.7l2.1 2.1M8.2 27.8l2.1-2.1M21.7 14.3l2.1-2.1" />
      <path {...a} d="M28 6h8v8M36 6L26 16" />
      <path {...s} d="M30 34h6v-6" />
    </>
  ),
};

export function ProcessGlyph({ slug, size = 40 }: { slug: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" strokeLinecap="square">
      {glyphs[slug]}
    </svg>
  );
}

export type Capability = {
  /** Live on the site and in the RFQ form. Inactive services are kept here, ready to switch on. */
  active: boolean;
  slug: string;
  code: string;
  title: string;
  seoTitle: string;
  metaDescription: string;
  short: string;
  intro: string[];
  typical: string[];
  materials: string[];
  send: string[];
  notes: string[];
};

export const capabilities: Capability[] = [
  {
    active: false,
    slug: "cnc-machining",
    code: "01",
    title: "CNC Machining",
    seoTitle: "CNC Machining in Southern Ontario",
    metaDescription:
      "Milled and turned parts from vetted Southern Ontario machine shops. Prototypes to production, one quote and one PO through Pressure Point.",
    short: "Milled and turned parts, prototypes through production runs.",
    intro: [
      "Machined parts go wrong in predictable ways: a shop that is great at one-off prototypes quotes a 2,000-piece run badly, or a production shop won't look at a single replacement shaft. We place each job with the shop whose equipment and volume actually fit it.",
      "Send a model and a drawing with your critical tolerances called out. We review it, quote it, and stay on it until the parts are on your dock.",
    ],
    typical: [
      "3- and multi-axis milled components",
      "Turned shafts, bushings, spacers and pins",
      "Replacement and reverse-engineered wear parts",
      "Fixtures, jigs and tooling plates",
      "Short-run production with repeat orders",
    ],
    materials: ["Mild & alloy steel", "Stainless", "Aluminum", "Brass & bronze", "Engineering plastics (UHMW, Delrin, nylon)"],
    send: [
      "3D model (STEP, IGES or SLDPRT)",
      "2D drawing (PDF) with tolerances, threads and surface finish",
      "Quantity, plus any future quantity you expect",
      "Material and any heat treat or plating",
    ],
    notes: [
      "Tight tolerances cost money. Flag the few features that really need them and we'll quote the rest to a sensible general tolerance.",
      "Material certs and first-article inspection reports can be requested on the RFQ.",
    ],
  },
  {
    active: true,
    slug: "laser-cutting",
    code: "02",
    title: "Laser Cutting",
    seoTitle: "Laser Cutting in Southern Ontario",
    metaDescription:
      "Sheet and plate laser cutting from Southern Ontario shops: blanks, brackets, gussets and kits. Send a DXF and get one quote from Pressure Point.",
    short: "Sheet and plate profiles, blanks and kitted parts from DXF.",
    intro: [
      "Laser-cut parts are the backbone of most fabrications, and they are usually where lead time slips first. We match your parts to a shop with the right laser, material on the floor and a schedule that fits your date.",
      "Cut-only, cut and formed, or cut, formed, welded and painted. Tell us how far down the line you want the part to go and we'll quote it as one job.",
    ],
    typical: [
      "Brackets, gussets, plates and base frames",
      "Flat blanks for forming",
      "Signage, panels and guards",
      "Nested part kits for assembly",
    ],
    materials: ["Mild steel sheet & plate", "Stainless", "Aluminum", "Galvanized and pre-painted sheet"],
    send: [
      "DXF flat pattern, 1:1, one part per file if possible",
      "Material and thickness for each part",
      "Quantity per part (and per kit, if kitted)",
      "Any edge, burr or marking requirements",
    ],
    notes: [
      "A STEP model lets us check your flat pattern against the formed part before it is cut.",
      "Tell us if parts will be painted or welded after cutting. It changes how they are processed.",
    ],
  },
  {
    active: false,
    slug: "forming-bending",
    code: "03",
    title: "Forming & Bending",
    seoTitle: "Press Brake Forming & Metal Bending in Southern Ontario",
    metaDescription:
      "Press brake forming, rolling and bending for sheet and plate parts, sourced from Southern Ontario shops by Pressure Point.",
    short: "Press brake forming, rolling and bending of sheet and plate.",
    intro: [
      "Formed parts live or die on bend allowance, tooling and the order of operations. We check your flat pattern and bend callouts against the shop's tooling before anything is cut, so you are not the one finding out the flange is 2 mm short.",
    ],
    typical: [
      "Formed brackets, channels and enclosures",
      "Hoppers, chutes and guards",
      "Rolled cylinders and cones",
      "Formed sheet-metal assemblies",
    ],
    materials: ["Mild steel", "Stainless", "Aluminum", "Galvanized"],
    send: [
      "3D model of the formed part (STEP or SLDPRT)",
      "Flat pattern DXF if you have one",
      "Drawing with bend dimensions and inside radius",
      "Quantity",
    ],
    notes: [
      "If you don't have a flat pattern, send the model and we'll have one developed for the shop's tooling.",
    ],
  },
  {
    active: false,
    slug: "welding",
    code: "04",
    title: "Welding",
    seoTitle: "Custom Welding in Southern Ontario (CWB Shops)",
    metaDescription:
      "MIG, TIG and structural welding through Southern Ontario shops, including CWB-certified shops when your job requires it. Quoted by Pressure Point.",
    short: "MIG, TIG and structural welding, with CWB shops when required.",
    intro: [
      "Not every weldment needs a CWB-certified shop, but when yours does, it is not optional. Tell us on the RFQ and we only route the job to shops that hold the certification your work requires.",
    ],
    typical: [
      "Welded frames, bases and skids",
      "Stainless and aluminum TIG work",
      "Structural and miscellaneous steel",
      "Repair and modification of existing equipment",
    ],
    materials: ["Mild & structural steel", "Stainless", "Aluminum"],
    send: [
      "Weldment drawing with weld symbols",
      "3D model of the assembly",
      "Certification requirements (CWB W47.1 / W47.2, procedures, inspection)",
      "Quantity and finish",
    ],
    notes: [
      "Ask for weld procedure data sheets or inspection on the RFQ if your customer will want them.",
    ],
  },
  {
    active: false,
    slug: "metal-fabrication",
    code: "05",
    title: "Fabrication & Assembly",
    seoTitle: "Custom Metal Fabrication in Southern Ontario",
    metaDescription:
      "Custom metal fabrication in Southern Ontario: cut, formed, welded, finished and assembled to print. One quote and one PO through Pressure Point.",
    short: "Cut, formed, welded and assembled to print as one job.",
    intro: [
      "Most real jobs cross several processes. Cutting at one shop, machining at another, paint at a third: someone has to coordinate the hand-offs, and on most projects that someone is you. With Pressure Point it is us.",
      "We quote the full routing, schedule each step and take responsibility for the finished part.",
    ],
    typical: [
      "Multi-process fabrications to print",
      "Frames, guards, platforms and enclosures",
      "Sub-assemblies with purchased hardware",
      "Kitted parts ready for your assembly line",
    ],
    materials: ["Steel", "Stainless", "Aluminum", "Mixed-material assemblies"],
    send: [
      "Assembly model and drawing package",
      "Bill of materials, including purchased components",
      "Finish requirements",
      "Quantity, delivery date and location",
    ],
    notes: [
      "If parts of the package are already made in-house, tell us. We can quote only the pieces you want built.",
    ],
  },
  {
    active: false,
    slug: "painting-finishing",
    code: "06",
    title: "Painting & Finishing",
    seoTitle: "Powder Coating & Industrial Painting in Southern Ontario",
    metaDescription:
      "Powder coating, wet paint, blasting and plating coordinated for your fabricated and machined parts. Sourced across Southern Ontario by Pressure Point.",
    short: "Powder coat, wet paint, blasting and plating.",
    intro: [
      "Finish is the part your customer sees first, and the step most often squeezed at the end of a schedule. We build it into the quote and the timeline from day one.",
    ],
    typical: [
      "Powder coating",
      "Industrial wet paint and primers",
      "Sand and shot blasting",
      "Zinc, galvanizing and other plating through finishing partners",
    ],
    materials: ["Steel", "Aluminum", "Stainless (passivation)"],
    send: [
      "Colour and gloss (RAL or supplier code)",
      "Coating spec or film thickness, if any",
      "Masking requirements, marked on the drawing",
      "Quantity",
    ],
    notes: [
      "Threaded holes and mating faces need masking. Mark them on the drawing to avoid rework.",
    ],
  },
  {
    active: false,
    slug: "wood-products",
    code: "07",
    title: "Wood Products",
    seoTitle: "Custom Wood Products & CNC Routing in Southern Ontario",
    metaDescription:
      "Custom wood products, crating, CNC-routed panels and millwork from Southern Ontario shops, quoted by Pressure Point.",
    short: "Crating, routed panels, millwork and wood components.",
    intro: [
      "Southern Ontario has excellent wood shops that rarely advertise. We bring them the same drawings-first process we use for metal: clear specs, a firm quote and one point of contact.",
    ],
    typical: [
      "Custom shipping crates and skids",
      "CNC-routed panels and components",
      "Millwork and fixtures",
      "Wood-and-steel combined builds",
    ],
    materials: ["Hardwoods", "Softwoods", "Plywood & sheet goods", "MDF and HPL"],
    send: [
      "Drawing or sketch with dimensions",
      "Species or sheet material and finish",
      "Quantity",
      "For crating: product weight and shipping method",
    ],
    notes: [
      "Need ISPM-15 heat-treated lumber for export crates? Say so on the RFQ.",
    ],
  },
  {
    active: false,
    slug: "equipment-design-build",
    code: "08",
    title: "Equipment Design & Build",
    seoTitle: "Custom Equipment Design & Build in Southern Ontario",
    metaDescription:
      "From SolidWorks design to finished machine: custom equipment, fixtures and production aids designed and built in Southern Ontario through Pressure Point.",
    short: "From SolidWorks design to a finished, assembled machine.",
    intro: [
      "Sometimes you don't have a drawing, you have a problem: a manual step that needs a fixture, a line that needs a conveyor section, a machine that no catalogue sells.",
      "We work from your requirements, sketches or an existing part to produce a SolidWorks design, then manage the build across the shops it needs, through to a tested, assembled unit.",
    ],
    typical: [
      "Production fixtures and assembly aids",
      "Material handling: carts, racks, conveyors, hoppers",
      "Custom machines and machine modifications",
      "Agricultural and specialty equipment",
    ],
    materials: ["Fabricated steel & aluminum", "Machined components", "Purchased mechanical & electrical parts"],
    send: [
      "What the equipment needs to do, and how fast",
      "Photos, sketches or the existing part",
      "Space, power and safety constraints",
      "Target budget and date, if known",
    ],
    notes: [
      "Design and build can be quoted together or separately, depending on how you want to buy it.",
    ],
  },
];

export const activeCapabilities = capabilities.filter((c) => c.active);
export const getCapability = (slug: string) => activeCapabilities.find((c) => c.slug === slug);

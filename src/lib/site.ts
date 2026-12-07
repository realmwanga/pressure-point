/**
 * Single source of truth for business details.
 * Anything marked TODO needs a real value before launch. Fields left `null`
 * are hidden on the site rather than shown as placeholders.
 */
export const site = {
  name: "JP Fehr",
  legalName: "JP Fehr", // TODO: registered business name once incorporated
  // TODO: replace with the real domain once purchased.
  url: process.env.NEXT_PUBLIC_SITE_URL ?? "https://jpfehr.ca",
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "quotes@jpfehr.ca",
  phone: (process.env.NEXT_PUBLIC_CONTACT_PHONE ?? null) as string | null, // e.g. "+1 519 555 0100"
  region: "Southern Ontario",
  // City / mailing address is optional. Leave null until there is a real one.
  locality: (process.env.NEXT_PUBLIC_LOCALITY ?? null) as string | null,
  quoteTurnaround: "2 business days", // the target, shown on the site; change if it isn't realistic
  tagline: "Custom parts and fabrication, sourced from Southern Ontario shops.",
  description:
    "JP Fehr sources CNC machining, laser cutting, forming, welding, fabrication, painting, wood products and complete equipment builds from vetted shops across Southern Ontario. One quote, one PO, one accountable contact.",
};

export const serviceArea = [
  "Kitchener",
  "Waterloo",
  "Cambridge",
  "Guelph",
  "Woodstock",
  "Stratford",
  "London",
  "Brantford",
  "Hamilton",
  "Burlington",
  "Oakville",
  "Mississauga",
  "Brampton",
  "Toronto",
  "Niagara",
  "St. Catharines",
  "Listowel",
  "Elmira",
];

export const fileTypes = [
  { ext: "STEP", note: ".step / .stp" },
  { ext: "IGES", note: ".iges / .igs" },
  { ext: "SLDPRT", note: "SolidWorks part / assy" },
  { ext: "DXF", note: "Flat patterns" },
  { ext: "DWG", note: "AutoCAD" },
  { ext: "PDF", note: "Drawings" },
];

/** Extensions accepted by the uploader (lower case, no dot). */
export const acceptedExtensions = [
  "step", "stp", "iges", "igs", "dxf", "dwg", "pdf",
  "sldprt", "sldasm", "slddrw", "x_t", "x_b", "stl",
  "zip", "png", "jpg", "jpeg", "heic",
];

export const MAX_FILE_MB = 100;
export const MAX_FILES = 20;

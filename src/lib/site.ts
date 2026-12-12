/**
 * Single source of truth for business details.
 * Anything marked TODO needs a real value before launch. Fields left `null`
 * are hidden on the site rather than shown as placeholders.
 */
export const site = {
  name: "Pressure Point Procurement",
  shortName: "Pressure Point",
  legalName: "Pressure Point Procurement", // TODO: registered business name once incorporated
  // Domain not chosen yet: set NEXT_PUBLIC_SITE_URL / NEXT_PUBLIC_CONTACT_EMAIL in the environment.
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://pressurepoint.ca").replace(/\/$/, ""),
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "quotes@pressurepoint.ca",
  phone: (process.env.NEXT_PUBLIC_CONTACT_PHONE ?? null) as string | null, // e.g. "+1 519 555 0100"
  region: "Canada", // where customers can order from
  shopRegion: "Southern Ontario and Manitoba", // where our partner shops are
  // City / mailing address is optional. Leave null until there is a real one.
  locality: (process.env.NEXT_PUBLIC_LOCALITY ?? null) as string | null,
  quoteTurnaround: "3 business days or less", // the promise shown across the site (Mwanga, 2026-12-12); counted from a complete request
  tagline: "Laser-cut parts from trusted Canadian shops, quoted and managed for you.",
  description:
    "Pressure Point Procurement sources laser-cut steel, stainless and aluminum parts for customers across Canada, cut by vetted shops in Southern Ontario and Manitoba. Send a file, get one firm quote, and track your order from cut to delivery.",
};

/** Where customers can order from (shown on the site). Partner shops are in site.shopRegion. */
export const serviceArea = [
  "British Columbia", "Alberta", "Saskatchewan", "Manitoba", "Ontario", "Quebec",
  "New Brunswick", "Nova Scotia", "Prince Edward Island", "Newfoundland and Labrador", "The territories",
];

export const fileTypes = [
  { ext: "DXF", note: "flat patterns, 1:1" },
  { ext: "DWG", note: "AutoCAD" },
  { ext: "STEP", note: ".step / .stp" },
  { ext: "SLDPRT", note: "SolidWorks" },
  { ext: "PDF", note: "drawings" },
];

/** Extensions accepted by the uploader (lower case, no dot). */
export const acceptedExtensions = [
  "step", "stp", "iges", "igs", "dxf", "dwg", "pdf",
  "sldprt", "sldasm", "slddrw", "x_t", "x_b", "stl",
  "zip", "png", "jpg", "jpeg", "heic",
];

export const MAX_FILE_MB = 100;
export const MAX_FILES = 20;

import { z } from "zod";
import { capabilities } from "./capabilities";
import { MAX_FILES } from "./site";
import { BEDS, DELIVERS, EXTRAS, HOURS, LASER_KW, LASER_TYPES, MAX_THICKNESS, PAYOUT, STOCK, TURNAROUND } from "./shop-profile";

const s = (max: number) => z.string().trim().max(max);
const opt = (max: number) => s(max).optional().default("");

export const certificationOptions = [
  "Material test reports (MTRs)",
  "Certificate of conformance",
  "First article inspection",
  "Canadian-made material",
] as const;

export const shopCertOptions = [
  "CWB W47.1 Div 1",
  "CWB W47.1 Div 2",
  "CWB W47.1 Div 3",
  "CWB W47.2 (aluminum)",
  "ISO 9001",
  "AS9100",
  "Controlled Goods (CGP)",
  "CSA / other",
] as const;

export const materialOptions = ["Mild steel", "Stainless", "Aluminum", "Brass / copper", "Plastics", "Wood"] as const;
export const volumeOptions = ["Prototypes & one-offs", "Short runs (10–500)", "Production (500+)"] as const;
export const capacityOptions = ["Under 20 hrs / week", "20–80 hrs / week", "80+ hrs / week", "Varies month to month"] as const;
export const sizeOptions = ["1–5", "6–20", "21–50", "51–100", "100+"] as const;

const slugs = capabilities.map((c) => c.slug) as [string, ...string[]];

const fileSchema = z.object({
  name: s(200).min(1),
  pathname: s(300).min(1),
  size: z.number().int().nonnegative(),
});

const base = {
  draftId: z.string().regex(/^[a-z0-9-]{16,64}$/),
  startedAt: z.number().int(),
  hp: z.string().max(500).optional().default(""), // honeypot; browsers may autofill it, so only a URL counts as a bot
  files: z.array(fileSchema).max(MAX_FILES).default([]),
};

export const partSchema = z.object({
  name: s(160).min(1, "Give the part a name or number"),
  quantity: z.coerce.number().int("Whole number").min(1, "At least 1").max(10_000_000),
  breaks: opt(120),
  material: s(160).min(1, "Pick a material"),
  thickness: s(80).min(1, "Pick a thickness"),
  finish: opt(160),
  fileKey: opt(300), // pathname of the file this part is cut from
});

export const rfqSchema = z
  .object({
    ...base,
    parts: z.array(partSchema).min(1).max(40),
    notes: opt(5000),
    certifications: z.array(z.enum(certificationOptions)).default([]),
    certNotes: opt(500),
    requiredBy: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date").or(z.literal("")).default(""),
    dateFlexible: z.boolean().default(false),
    deliveryMethod: z.enum(["delivery", "pickup"]).default("delivery"),
    deliveryAddress: opt(300),
    nda: z.boolean().default(false),
    name: s(120).min(2, "Your name"),
    company: s(160).min(1, "Company name"),
    email: z.email("Valid email please").max(200),
    phone: opt(40),
    role: opt(120),
    referral: opt(200),
    findChat: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/).optional(),
    noDrawing: z.boolean().optional().default(false), // "No file yet": our designer draws it first
  })
  .refine((v) => v.dateFlexible || v.requiredBy !== "", { path: ["requiredBy"], message: "Pick a date or tick flexible" })
  .refine((v) => v.deliveryMethod === "pickup" || v.deliveryAddress.length > 3, { path: ["deliveryAddress"], message: "Where should we deliver?" });

export type RfqInput = z.infer<typeof rfqSchema>;

const pick = <T extends readonly string[]>(opts: T) => z.enum(opts as unknown as [string, ...string[]]).or(z.literal("")).default("");

/** The phone-first shop sign-up (/join) and the shop's own "update my details" page. */
export const joinSchema = z.object({
  startedAt: z.number().int(),
  hp: z.string().max(500).optional().default(""),
  token: z.string().regex(/^[A-Za-z0-9_-]{20,64}$/).optional(), // set when a shop edits its own profile
  company: s(160).min(1, "Shop name"),
  city: s(120).min(2, "Town"),
  contactName: s(120).min(2, "Your name"),
  phone: s(40).refine((v) => v.replace(/\D/g, "").length >= 10, "Mobile number with area code"),
  email: z.email("Valid email please").max(200),
  laserType: z.enum(LASER_TYPES, { error: "Pick one" }),
  laserKw: pick(LASER_KW),
  laserBed: z.enum(BEDS.map((b) => b.label) as unknown as [string, ...string[]], { error: "Pick a bed size" }),
  laserMore: opt(1000),
  maxThickness: z.partialRecord(z.enum(["mild", "stainless", "aluminum", "galv"]), z.enum(MAX_THICKNESS.map((t) => t.label) as unknown as [string, ...string[]])).default({}),
  extras: z.array(z.enum(EXTRAS)).default([]),
  stock: pick(STOCK),
  hours: pick(HOURS),
  turnaround: pick(TURNAROUND),
  delivers: pick(DELIVERS),
  payoutMethod: pick(PAYOUT),
  payoutTo: opt(200),
  legalName: opt(200),
  hstNumber: opt(40),
  agree: z.boolean().default(false),
}).refine((v) => Object.values(v.maxThickness).some((t) => t !== "No"), { path: ["maxThickness"], message: "Pick at least one material" })
  .refine((v) => v.token || v.agree, { path: ["agree"], message: "Please agree to continue" });

export type JoinInput = z.infer<typeof joinSchema>;

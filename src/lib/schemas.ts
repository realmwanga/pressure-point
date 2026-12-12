import { z } from "zod";
import { capabilities } from "./capabilities";
import { MAX_FILES } from "./site";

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
  hp: z.string().max(0).optional().default(""), // honeypot: must stay empty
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
  })
  .refine((v) => v.dateFlexible || v.requiredBy !== "", { path: ["requiredBy"], message: "Pick a date or tick flexible" })
  .refine((v) => v.deliveryMethod === "pickup" || v.deliveryAddress.length > 3, { path: ["deliveryAddress"], message: "Where should we deliver?" });

export type RfqInput = z.infer<typeof rfqSchema>;

export const shopSchema = z.object({
  ...base,
  company: s(160).min(1, "Shop name"),
  contactName: s(120).min(2, "Your name"),
  email: z.email("Valid email please").max(200),
  phone: s(40).min(7, "Phone number"),
  website: opt(200).refine((v) => v === "" || /\./.test(v), "Check the address"),
  city: s(120).min(2, "City or town"),
  employees: z.enum(sizeOptions).or(z.literal("")).default(""),
  processes: z.array(z.enum(slugs)).min(1, "Pick at least one"),
  equipment: s(4000).min(10, "List your main equipment"),
  materials: z.array(z.enum(materialOptions)).default([]),
  envelope: opt(400),
  certifications: z.array(z.enum(shopCertOptions)).default([]),
  certNotes: opt(400),
  volumes: z.array(z.enum(volumeOptions)).default([]),
  capacity: z.enum(capacityOptions).or(z.literal("")).default(""),
  leadTime: opt(200),
  notes: opt(3000),
  agree: z.literal(true, { error: "Please confirm to continue" }),
});

export type ShopInput = z.infer<typeof shopSchema>;

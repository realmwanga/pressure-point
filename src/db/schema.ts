import { boolean, doublePrecision, index, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

const id = () => text("id").primaryKey();
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export type DxfInfo = {
  units: string;
  width: number; // mm
  height: number; // mm
  cutLength: number; // mm
  pierces: number;
  entities: number;
  path: string; // SVG path, y flipped, origin at min corner
  truncated?: boolean;
};

export type ShopStatus = "applied" | "approved" | "paused" | "declined";
export type MaterialKey = "mild" | "stainless" | "aluminum" | "galv";
export type LaserMachine = { type: string; kw: string; bed: string; more?: string };

export type JobStatus =
  | "new" | "drawing" | "quoting" | "quoted" | "ordered" | "in_production" | "ready" | "shipped" | "delivered"
  | "lost" | "cancelled";

export const customers = pgTable("customers", {
  id: id(),
  company: text("company").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  role: text("role"),
  createdAt: created(),
});

export const shops = pgTable("shops", {
  id: id(),
  name: text("name").notNull(),
  contactName: text("contact_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  city: text("city"),
  website: text("website"),
  processes: jsonb("processes").$type<string[]>().notNull().default([]),
  equipment: text("equipment"),
  materials: jsonb("materials").$type<string[]>().notNull().default([]),
  envelope: text("envelope"),
  certifications: jsonb("certifications").$type<string[]>().notNull().default([]),
  certNotes: text("cert_notes"),
  volumes: jsonb("volumes").$type<string[]>().notNull().default([]),
  capacity: text("capacity"),
  leadTime: text("lead_time"),
  employees: text("employees"),
  notes: text("notes"),
  internalNotes: text("internal_notes"),
  rating: text("rating"),
  status: text("status").$type<ShopStatus>().notNull().default("applied"),
  // ---- structured laser profile (from /join) ----
  token: text("token").unique(), // the shop's private home page /shop/<token>
  laser: jsonb("laser").$type<LaserMachine | null>(),
  maxThickness: jsonb("max_thickness").$type<Partial<Record<MaterialKey, string>>>().notNull().default({}),
  extras: jsonb("extras").$type<string[]>().notNull().default([]),
  stock: text("stock"),
  hours: text("hours"),
  turnaround: text("turnaround"),
  delivers: text("delivers"),
  payoutMethod: text("payout_method"),
  payoutTo: text("payout_to"),
  legalName: text("legal_name"),
  hstNumber: text("hst_number"),
  agreedAt: timestamp("agreed_at", { withTimezone: true }),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  available: boolean("available").notNull().default(true),
  availableAt: timestamp("available_at", { withTimezone: true }),
  createdAt: created(),
});

export const jobs = pgTable(
  "jobs",
  {
    id: id(),
    seq: serial("seq").notNull(),
    ref: text("ref").notNull().unique(),
    customerId: text("customer_id").notNull().references(() => customers.id),
    status: text("status").$type<JobStatus>().notNull().default("new"),
    process: text("process").notNull().default("laser-cutting"),
    requiredBy: text("required_by"),
    dateFlexible: boolean("date_flexible").notNull().default(false),
    deliveryMethod: text("delivery_method").$type<"delivery" | "pickup">().notNull().default("delivery"),
    deliveryAddress: text("delivery_address"),
    nda: boolean("nda").notNull().default(false),
    certifications: jsonb("certifications").$type<string[]>().notNull().default([]),
    certNotes: text("cert_notes"),
    notes: text("notes"),
    internalNotes: text("internal_notes"),
    referral: text("referral"),
    token: text("token").notNull().unique(),
    customerPo: text("customer_po"),
    awardedRequestId: text("awarded_request_id"),
    acceptedQuoteId: text("accepted_quote_id"),
    carrier: text("carrier"),
    trackingNumber: text("tracking_number"),
    trackingUrl: text("tracking_url"),
    eta: text("eta"),
    shippedAt: timestamp("shipped_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    lostReason: text("lost_reason"),
    createdAt: created(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("jobs_status_idx").on(t.status)],
);

export const parts = pgTable("parts", {
  id: id(),
  jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
  idx: integer("idx").notNull(),
  name: text("name").notNull(),
  material: text("material"),
  thickness: text("thickness"),
  quantity: integer("quantity").notNull(),
  breaks: text("breaks"),
  finish: text("finish"),
  fileId: text("file_id"),
});

export const files = pgTable("files", {
  id: id(),
  jobId: text("job_id").references(() => jobs.id, { onDelete: "cascade" }),
  shopId: text("shop_id").references(() => shops.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  pathname: text("pathname").notNull(),
  size: integer("size").notNull(),
  ext: text("ext").notNull(),
  dxf: jsonb("dxf").$type<DxfInfo>(),
  createdAt: created(),
});

export type ShopLine = { partId: string; unitCents: number };

export const shopRequests = pgTable(
  "shop_requests",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    shopId: text("shop_id").notNull().references(() => shops.id),
    token: text("token").notNull().unique(),
    status: text("status").$type<"sent" | "viewed" | "quoted" | "declined" | "awarded" | "not_awarded" | "withdrawn">().notNull().default("sent"),
    message: text("message"),
    respondBy: text("respond_by"),
    lines: jsonb("lines").$type<ShopLine[]>(),
    extraCents: integer("extra_cents").notNull().default(0), // setup / other charges from the shop
    totalCents: integer("total_cents"),
    leadDays: integer("lead_days"),
    shopNotes: text("shop_notes"),
    enteredBy: text("entered_by"), // set when the team keyed in a phoned-in price
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (t) => [index("shop_requests_job_idx").on(t.jobId)],
);

export type QuoteLine = {
  partId: string | null;
  label: string;
  qty: number;
  unitCostCents: number;
  unitCents: number;
  totalCents: number;
  override?: boolean;
};

export const quotes = pgTable(
  "quotes",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    n: integer("n").notNull(),
    number: text("number").notNull(),
    shopRequestId: text("shop_request_id"),
    status: text("status").$type<"draft" | "sent" | "accepted" | "declined" | "superseded">().notNull().default("draft"),
    lines: jsonb("lines").$type<QuoteLine[]>().notNull(),
    markupBp: integer("markup_bp").notNull(),
    costCents: integer("cost_cents").notNull(),
    deliveryCostCents: integer("delivery_cost_cents").notNull().default(0),
    deliveryCents: integer("delivery_cents").notNull().default(0),
    subtotalCents: integer("subtotal_cents").notNull(),
    taxBp: integer("tax_bp").notNull(),
    taxCents: integer("tax_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    leadDays: integer("lead_days"),
    validUntil: text("valid_until"),
    note: text("note"),
    token: text("token").notNull().unique(),
    createdBy: text("created_by"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedName: text("accepted_name"),
    poNumber: text("po_number"),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
    declineReason: text("decline_reason"),
    createdAt: created(),
  },
  (t) => [index("quotes_job_idx").on(t.jobId)],
);

export const events = pgTable(
  "events",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    actor: text("actor").notNull(), // "customer" | "shop:<name>" | "ops:<email>" | "system"
    kind: text("kind").notNull(),
    message: text("message").notNull(),
    customerVisible: boolean("customer_visible").notNull().default(false),
  },
  (t) => [index("events_job_idx").on(t.jobId)],
);

/**
 * Drawings made in-house for RFQs that arrived without one. One row per round:
 * brief to the designer, drawing back, team check, customer approval or changes (which starts the next round).
 */
export type DesignFile = { name: string; pathname: string; size: number; ext: string; dxf: DxfInfo | null };
/**
 * quote: designer is pricing the drawing · quoted: our price is with the customer · accepted: customer said yes, waiting on payment
 * declined: customer said no · drawing: designer is drawing · review: team checks · customer: customer checks the drawing
 * approved / changes (customer) · redo (team sent back) · cancelled
 */
export type DesignStatus = "quote" | "quoted" | "accepted" | "declined" | "drawing" | "review" | "customer" | "approved" | "changes" | "redo" | "cancelled";
export const designs = pgTable(
  "designs",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    n: integer("n").notNull(),
    status: text("status").$type<DesignStatus>().notNull().default("drawing"),
    brief: text("brief").notNull(),
    designerName: text("designer_name"),
    designerEmail: text("designer_email"),
    designerToken: text("designer_token").notNull().unique(), // /d/<token>: the designer's page
    approvalToken: text("approval_token").notNull().unique(), // /approve/<token>: the customer's page
    files: jsonb("files").$type<DesignFile[]>().notNull().default([]),
    designerNote: text("designer_note"),
    teamNote: text("team_note"), // sent to the customer with the drawing, or to the designer when sent back
    customerComment: text("customer_comment"),
    approvedName: text("approved_name"),
    // the drawing service is paid: the designer prices it, we add our markup, the customer pays us
    designerCents: integer("designer_cents"), // what the designer charges us
    priceCents: integer("price_cents"), // what we charge the customer, before tax
    taxCents: integer("tax_cents"),
    leadDays: integer("lead_days"), // business days to draw it
    quoteNote: text("quote_note"),
    quotedAt: timestamp("quoted_at", { withTimezone: true }),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    acceptedName: text("accepted_name"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    createdBy: text("created_by"),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
    drawnAt: timestamp("drawn_at", { withTimezone: true }),
    toCustomerAt: timestamp("to_customer_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [index("designs_job_idx").on(t.jobId)],
);
export type Design = typeof designs.$inferSelect;

/** Messages between the customer and the designer about a drawing. They go through us: neither side sees the other's contact details. */
export const designMessages = pgTable(
  "design_messages",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    author: text("author").notNull(), // "customer" | "designer" | "team:<email>"
    text: text("text").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("design_messages_job_idx").on(t.jobId)],
);
export type DesignMessage = typeof designMessages.$inferSelect;

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
});

export type Job = typeof jobs.$inferSelect;
export type Part = typeof parts.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type Shop = typeof shops.$inferSelect;
export type ShopRequest = typeof shopRequests.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type EventRow = typeof events.$inferSelect;

/** Conversations buyers have with FIND on the public site. Kept so the team can read them and see what people ask. */
export type FindChatMessage = { role: "user" | "assistant"; text: string; at: string; file?: string };
export type FindDraft = {
  parts: { name: string; quantity: number; material: string; thickness: string; finish?: string }[];
  notes?: string; requiredBy?: string; dateFlexible?: boolean; deliveryMethod?: "delivery" | "pickup"; deliveryAddress?: string;
  name?: string; company?: string; email?: string; phone?: string;
};
export const findChats = pgTable(
  "find_chats",
  {
    id: text("id").primaryKey(), // random id made in the browser
    ipHash: text("ip_hash").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    lastAt: timestamp("last_at", { withTimezone: true }).notNull().defaultNow(),
    turns: integer("turns").notNull().default(0), // buyer messages
    files: integer("files").notNull().default(0), // drawings or photos sent in the chat
    messages: jsonb("messages").$type<FindChatMessage[]>().notNull().default([]),
    draft: jsonb("draft").$type<FindDraft>(),
    rfqRef: text("rfq_ref"),
    page: text("page"),
    kind: text("kind").$type<"public" | "team">().notNull().default("public"), // public = website buyers, team = back-office FIND in the CRM
    userEmail: text("user_email"), // team chats: who asked
  },
  (t) => [index("find_chats_last_idx").on(t.lastAt), index("find_chats_ip_idx").on(t.ipHash), index("find_chats_kind_idx").on(t.kind)],
);
export type FindChat = typeof findChats.$inferSelect;

/**
 * Everything that happens outside a job: sign-ins, settings, shop sign-ups and changes.
 * Job events live in `events`; the CRM activity page merges both.
 */
export type ActivityArea = "team" | "shop" | "settings" | "outreach";
export const activity = pgTable(
  "activity",
  {
    id: id(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    actor: text("actor").notNull(), // "ops:<email>" | "shop:<name>" | "system" | "someone"
    area: text("area").$type<ActivityArea>().notNull(),
    kind: text("kind").notNull(),
    message: text("message").notNull(),
    link: text("link"), // CRM path, e.g. /ops/shops/<id>
  },
  (t) => [index("activity_at_idx").on(t.at)],
);
export type Activity = typeof activity.$inferSelect;

/**
 * Cold outreach (CASL): businesses we found on the web and may email once.
 * We only keep an address that the business itself publishes, with the page, the date and the text
 * around it as proof (CASL "conspicuous publication"). Nothing is sent until a person approves it.
 */
export type ProspectKind = "shop" | "buyer";
export type ProspectStatus = "review" | "approved" | "sent" | "replied" | "not_interested" | "bounced" | "unsubscribed" | "skipped";
export const prospects = pgTable(
  "prospects",
  {
    id: id(),
    kind: text("kind").$type<ProspectKind>().notNull(),
    segment: text("segment").notNull(), // "laser shop", "sign shop", "trailer manufacturer", ...
    company: text("company").notNull(),
    website: text("website"),
    domain: text("domain"), // lower case, no www: used to avoid emailing one company twice
    city: text("city"),
    province: text("province"), // ON | MB
    email: text("email").notNull().unique(), // lower case
    contactName: text("contact_name"),
    contactRole: text("contact_role"),
    phone: text("phone"), // main business phone as published on their site (for Jake's call list)
    why: text("why"), // why the message is relevant to this business (CASL: relevant to their role)
    sourceUrl: text("source_url").notNull(), // the page where the business publishes the address
    evidence: text("evidence"), // text around the address on that page, as we saw it
    checkedAt: timestamp("checked_at", { withTimezone: true }), // when our server confirmed the address on the page
    search: text("search"), // the search that found it
    hook: text("hook"), // one opening line written for this business
    subject: text("subject"),
    body: text("body"), // the email as approved (plain text, without the footer)
    status: text("status").$type<ProspectStatus>().notNull().default("review"),
    token: text("token").notNull().unique(), // unsubscribe link /u/<token>
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    sentFrom: text("sent_from"),
    messageId: text("message_id"),
    sendError: text("send_error"),
    outcomeAt: timestamp("outcome_at", { withTimezone: true }),
    note: text("note"),
    createdAt: created(),
  },
  (t) => [index("prospects_status_idx").on(t.status), index("prospects_domain_idx").on(t.domain)],
);
export type Prospect = typeof prospects.$inferSelect;

/** Addresses and domains that must never get outreach again (unsubscribes, "stop" replies, bounces, team choice). */
export const outreachSuppress = pgTable("outreach_suppress", {
  value: text("value").primaryKey(), // an email address or "@domain.ca"
  reason: text("reason").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/* ---------------- PP-QC: shop quality control ---------------- */

/**
 * One row per job that has a QC plan. `token` is the shop-floor link (/f/<token>, also printed as a QR):
 * the floor sees parts, checks and its own readings, never prices or the customer.
 * `round` goes up when Pressure Point orders a remake or rework; earlier rounds stay in the record.
 */
export type QcUnit = "mm" | "in";
export const qcJobs = pgTable("qc_jobs", {
  jobId: text("job_id").primaryKey().references(() => jobs.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  unit: text("unit").$type<QcUnit>().notNull().default("mm"),
  samples: integer("samples").notNull().default(3), // pieces measured per part: first, middle, last
  round: integer("round").notNull().default(1),
  location: text("location"), // where the finished parts are sitting, e.g. "Bay 3, rack B"
  locationBy: text("location_by"),
  locationAt: timestamp("location_at", { withTimezone: true }),
  createdAt: created(),
});

/** The inspection plan: what to measure on each part. Editing a check that has readings retires it and adds the next revision. */
export const qcChecks = pgTable(
  "qc_checks",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    partId: text("part_id").notNull().references(() => parts.id, { onDelete: "cascade" }),
    idx: integer("idx").notNull(), // order on the sheet; letter A, B, C... per part
    label: text("label").notNull(),
    how: text("how"), // how / where to measure it
    nominal: doublePrecision("nominal").notNull(),
    tolMinus: doublePrecision("tol_minus").notNull(),
    tolPlus: doublePrecision("tol_plus").notNull(),
    exact: doublePrecision("exact").notNull(), // within this of the target counts as exact (gauge resolution)
    rev: integer("rev").notNull().default(1),
    active: boolean("active").notNull().default(true),
    replacesId: text("replaces_id"),
    createdBy: text("created_by").notNull(),
    createdAt: created(),
  },
  (t) => [index("qc_checks_job_idx").on(t.jobId)],
);
export type QcCheck = typeof qcChecks.$inferSelect;

/**
 * Every reading ever entered. Never updated or deleted: a correction is a new row that `replaces` the old one,
 * and "measure again" is a void row. The current value of a cell is the newest row for (check, sample, round).
 */
export type QcResult = "exact" | "ok" | "out" | "void";
export const qcReadings = pgTable(
  "qc_readings",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    checkId: text("check_id").notNull().references(() => qcChecks.id, { onDelete: "cascade" }),
    sample: integer("sample").notNull(), // 1..samples
    round: integer("round").notNull(),
    value: doublePrecision("value"),
    result: text("result").$type<QcResult>().notNull(),
    replacesId: text("replaces_id"),
    by: text("by").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("qc_readings_job_idx").on(t.jobId)],
);
export type QcReading = typeof qcReadings.$inferSelect;

export type QcPhotoStage = "first" | "finished" | "packed" | "problem";
export const qcPhotos = pgTable(
  "qc_photos",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    stage: text("stage").$type<QcPhotoStage>().notNull(),
    name: text("name").notNull(),
    pathname: text("pathname").notNull(),
    size: integer("size").notNull(),
    by: text("by").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("qc_photos_job_idx").on(t.jobId)],
);
export type QcPhoto = typeof qcPhotos.$inferSelect;

/**
 * Quality holds. Opened by an out-of-tolerance reading (auto), or a problem reported by the floor or the shop office.
 * While one is open the shop cannot mark the job ready. Only Pressure Point closes it, with a decision
 * (an auto hold also closes itself when the floor corrects a mistyped reading).
 */
export type QcDecision = "corrected" | "remake" | "rework" | "accept" | "remeasure";
export const qcHolds = pgTable(
  "qc_holds",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    round: integer("round").notNull(),
    source: text("source").$type<"reading" | "floor" | "office">().notNull(),
    readingId: text("reading_id"),
    problem: text("problem"), // what the floor or office said
    reportedAt: timestamp("reported_at", { withTimezone: true }), // when someone confirmed it as a real problem (team emailed)
    openedBy: text("opened_by").notNull(),
    openedAt: timestamp("opened_at", { withTimezone: true }).notNull().defaultNow(),
    decision: text("decision").$type<QcDecision>(),
    decisionNote: text("decision_note"),
    customerOk: text("customer_ok"), // for "accept": who at the customer agreed, how and when
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [index("qc_holds_job_idx").on(t.jobId)],
);
export type QcHold = typeof qcHolds.$inferSelect;

/** Permanent QC history: every reading, correction, photo, hold, decision, spec revision and location. Append only. */
export const qcLog = pgTable(
  "qc_log",
  {
    id: id(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    actor: text("actor").notNull(), // "floor:<name>" | "office:<shop>" | "ops:<email>" | "system"
    kind: text("kind").notNull(),
    message: text("message").notNull(),
    round: integer("round"),
  },
  (t) => [index("qc_log_job_idx").on(t.jobId)],
);
export type QcLogRow = typeof qcLog.$inferSelect;

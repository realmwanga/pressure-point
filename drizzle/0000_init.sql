CREATE TABLE "customers" (
	"id" text PRIMARY KEY NOT NULL,
	"company" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"role" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor" text NOT NULL,
	"kind" text NOT NULL,
	"message" text NOT NULL,
	"customer_visible" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text,
	"shop_id" text,
	"name" text NOT NULL,
	"pathname" text NOT NULL,
	"size" integer NOT NULL,
	"ext" text NOT NULL,
	"dxf" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"seq" serial NOT NULL,
	"ref" text NOT NULL,
	"customer_id" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"process" text DEFAULT 'laser-cutting' NOT NULL,
	"required_by" text,
	"date_flexible" boolean DEFAULT false NOT NULL,
	"delivery_method" text DEFAULT 'delivery' NOT NULL,
	"delivery_address" text,
	"nda" boolean DEFAULT false NOT NULL,
	"certifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cert_notes" text,
	"notes" text,
	"internal_notes" text,
	"referral" text,
	"token" text NOT NULL,
	"customer_po" text,
	"awarded_request_id" text,
	"accepted_quote_id" text,
	"carrier" text,
	"tracking_number" text,
	"tracking_url" text,
	"eta" text,
	"shipped_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"lost_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jobs_ref_unique" UNIQUE("ref"),
	CONSTRAINT "jobs_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "parts" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"idx" integer NOT NULL,
	"name" text NOT NULL,
	"material" text,
	"thickness" text,
	"quantity" integer NOT NULL,
	"breaks" text,
	"finish" text,
	"file_id" text
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"n" integer NOT NULL,
	"number" text NOT NULL,
	"shop_request_id" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"lines" jsonb NOT NULL,
	"markup_bp" integer NOT NULL,
	"cost_cents" integer NOT NULL,
	"delivery_cost_cents" integer DEFAULT 0 NOT NULL,
	"delivery_cents" integer DEFAULT 0 NOT NULL,
	"subtotal_cents" integer NOT NULL,
	"tax_bp" integer NOT NULL,
	"tax_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"lead_days" integer,
	"valid_until" text,
	"note" text,
	"token" text NOT NULL,
	"created_by" text,
	"sent_at" timestamp with time zone,
	"viewed_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"accepted_name" text,
	"po_number" text,
	"declined_at" timestamp with time zone,
	"decline_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "quotes_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"shop_id" text NOT NULL,
	"token" text NOT NULL,
	"status" text DEFAULT 'sent' NOT NULL,
	"message" text,
	"respond_by" text,
	"lines" jsonb,
	"extra_cents" integer DEFAULT 0 NOT NULL,
	"total_cents" integer,
	"lead_days" integer,
	"shop_notes" text,
	"entered_by" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"viewed_at" timestamp with time zone,
	"responded_at" timestamp with time zone,
	CONSTRAINT "shop_requests_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"contact_name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"city" text,
	"website" text,
	"processes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"equipment" text,
	"materials" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"envelope" text,
	"certifications" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cert_notes" text,
	"volumes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"capacity" text,
	"lead_time" text,
	"employees" text,
	"notes" text,
	"internal_notes" text,
	"rating" text,
	"status" text DEFAULT 'applied' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parts" ADD CONSTRAINT "parts_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_requests" ADD CONSTRAINT "shop_requests_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_requests" ADD CONSTRAINT "shop_requests_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_job_idx" ON "events" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "jobs_status_idx" ON "jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "quotes_job_idx" ON "quotes" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "shop_requests_job_idx" ON "shop_requests" USING btree ("job_id");
CREATE TABLE "design_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"author" text NOT NULL,
	"text" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "designer_cents" integer;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "price_cents" integer;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "tax_cents" integer;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "lead_days" integer;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "quote_note" text;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "quoted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "accepted_name" text;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "paid_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "designs" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "design_messages" ADD CONSTRAINT "design_messages_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_messages_job_idx" ON "design_messages" USING btree ("job_id");
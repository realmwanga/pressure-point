ALTER TABLE "shops" ADD COLUMN "token" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "laser" jsonb;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "max_thickness" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "extras" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "stock" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "hours" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "turnaround" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "delivers" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "payout_method" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "payout_to" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "legal_name" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "hst_number" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "agreed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "available" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "available_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_token_unique" UNIQUE("token");
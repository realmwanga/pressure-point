CREATE TABLE "outreach_suppress" (
	"value" text PRIMARY KEY NOT NULL,
	"reason" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prospects" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"segment" text NOT NULL,
	"company" text NOT NULL,
	"website" text,
	"domain" text,
	"city" text,
	"province" text,
	"email" text NOT NULL,
	"contact_name" text,
	"contact_role" text,
	"why" text,
	"source_url" text NOT NULL,
	"evidence" text,
	"checked_at" timestamp with time zone,
	"search" text,
	"hook" text,
	"subject" text,
	"body" text,
	"status" text DEFAULT 'review' NOT NULL,
	"token" text NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"sent_from" text,
	"message_id" text,
	"send_error" text,
	"outcome_at" timestamp with time zone,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prospects_email_unique" UNIQUE("email"),
	CONSTRAINT "prospects_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE INDEX "prospects_status_idx" ON "prospects" USING btree ("status");--> statement-breakpoint
CREATE INDEX "prospects_domain_idx" ON "prospects" USING btree ("domain");
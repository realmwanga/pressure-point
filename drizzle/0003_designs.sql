CREATE TABLE "designs" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"n" integer NOT NULL,
	"status" text DEFAULT 'drawing' NOT NULL,
	"brief" text NOT NULL,
	"designer_name" text,
	"designer_email" text,
	"designer_token" text NOT NULL,
	"approval_token" text NOT NULL,
	"files" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"designer_note" text,
	"team_note" text,
	"customer_comment" text,
	"approved_name" text,
	"created_by" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"drawn_at" timestamp with time zone,
	"to_customer_at" timestamp with time zone,
	"viewed_at" timestamp with time zone,
	"decided_at" timestamp with time zone,
	CONSTRAINT "designs_designer_token_unique" UNIQUE("designer_token"),
	CONSTRAINT "designs_approval_token_unique" UNIQUE("approval_token")
);
--> statement-breakpoint
ALTER TABLE "designs" ADD CONSTRAINT "designs_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "designs_job_idx" ON "designs" USING btree ("job_id");
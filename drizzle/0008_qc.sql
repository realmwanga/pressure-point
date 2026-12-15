CREATE TABLE "qc_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"part_id" text NOT NULL,
	"idx" integer NOT NULL,
	"label" text NOT NULL,
	"how" text,
	"nominal" double precision NOT NULL,
	"tol_minus" double precision NOT NULL,
	"tol_plus" double precision NOT NULL,
	"exact" double precision NOT NULL,
	"rev" integer DEFAULT 1 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"replaces_id" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qc_holds" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"round" integer NOT NULL,
	"source" text NOT NULL,
	"reading_id" text,
	"problem" text,
	"reported_at" timestamp with time zone,
	"opened_by" text NOT NULL,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decision" text,
	"decision_note" text,
	"customer_ok" text,
	"decided_by" text,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "qc_jobs" (
	"job_id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"unit" text DEFAULT 'mm' NOT NULL,
	"samples" integer DEFAULT 3 NOT NULL,
	"round" integer DEFAULT 1 NOT NULL,
	"location" text,
	"location_by" text,
	"location_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "qc_jobs_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "qc_log" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor" text NOT NULL,
	"kind" text NOT NULL,
	"message" text NOT NULL,
	"round" integer
);
--> statement-breakpoint
CREATE TABLE "qc_photos" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"round" integer NOT NULL,
	"stage" text NOT NULL,
	"name" text NOT NULL,
	"pathname" text NOT NULL,
	"size" integer NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qc_readings" (
	"id" text PRIMARY KEY NOT NULL,
	"job_id" text NOT NULL,
	"check_id" text NOT NULL,
	"sample" integer NOT NULL,
	"round" integer NOT NULL,
	"value" double precision,
	"result" text NOT NULL,
	"replaces_id" text,
	"by" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "qc_checks" ADD CONSTRAINT "qc_checks_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_checks" ADD CONSTRAINT "qc_checks_part_id_parts_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."parts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_holds" ADD CONSTRAINT "qc_holds_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_jobs" ADD CONSTRAINT "qc_jobs_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_log" ADD CONSTRAINT "qc_log_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_photos" ADD CONSTRAINT "qc_photos_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_readings" ADD CONSTRAINT "qc_readings_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qc_readings" ADD CONSTRAINT "qc_readings_check_id_qc_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."qc_checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "qc_checks_job_idx" ON "qc_checks" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "qc_holds_job_idx" ON "qc_holds" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "qc_log_job_idx" ON "qc_log" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "qc_photos_job_idx" ON "qc_photos" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "qc_readings_job_idx" ON "qc_readings" USING btree ("job_id");
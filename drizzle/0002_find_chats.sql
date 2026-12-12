CREATE TABLE "find_chats" (
	"id" text PRIMARY KEY NOT NULL,
	"ip_hash" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_at" timestamp with time zone DEFAULT now() NOT NULL,
	"turns" integer DEFAULT 0 NOT NULL,
	"files" integer DEFAULT 0 NOT NULL,
	"messages" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"draft" jsonb,
	"rfq_ref" text,
	"page" text
);
--> statement-breakpoint
CREATE INDEX "find_chats_last_idx" ON "find_chats" USING btree ("last_at");--> statement-breakpoint
CREATE INDEX "find_chats_ip_idx" ON "find_chats" USING btree ("ip_hash");
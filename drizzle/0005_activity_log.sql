CREATE TABLE "activity" (
	"id" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor" text NOT NULL,
	"area" text NOT NULL,
	"kind" text NOT NULL,
	"message" text NOT NULL,
	"link" text
);
--> statement-breakpoint
ALTER TABLE "find_chats" ADD COLUMN "kind" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "find_chats" ADD COLUMN "user_email" text;--> statement-breakpoint
CREATE INDEX "activity_at_idx" ON "activity" USING btree ("at");--> statement-breakpoint
CREATE INDEX "find_chats_kind_idx" ON "find_chats" USING btree ("kind");
CREATE TABLE "habit_logs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" bigint NOT NULL,
	"date" date NOT NULL,
	"target_ids" text[] NOT NULL,
	"done_ids" text[] NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_exercises" ADD COLUMN "target_weight_kg" double precision;--> statement-breakpoint
ALTER TABLE "plan_exercises" ADD COLUMN "progression" jsonb;--> statement-breakpoint
ALTER TABLE "habit_logs" ADD CONSTRAINT "habit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "habit_logs_user_version_idx" ON "habit_logs" USING btree ("user_id","version");
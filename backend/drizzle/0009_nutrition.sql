CREATE TABLE "meal_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" bigint NOT NULL,
	"date" date NOT NULL,
	"meal" text NOT NULL,
	"name" text NOT NULL,
	"serving" text NOT NULL,
	"quantity" double precision NOT NULL,
	"kcal" double precision NOT NULL,
	"protein_g" double precision,
	"carbs_g" double precision,
	"fat_g" double precision,
	"fibre_g" double precision,
	"sodium_mg" double precision,
	"usual_food_id" uuid,
	"source" text NOT NULL,
	"logged_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usual_foods" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" bigint NOT NULL,
	"name" text NOT NULL,
	"serving" text NOT NULL,
	"kcal" double precision NOT NULL,
	"protein_g" double precision,
	"carbs_g" double precision,
	"fat_g" double precision,
	"fibre_g" double precision,
	"sodium_mg" double precision
);
--> statement-breakpoint
CREATE TABLE "water_days" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"deleted_at" timestamp with time zone,
	"version" bigint NOT NULL,
	"date" date NOT NULL,
	"millilitres" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "nutrition_depth" text DEFAULT 'simple' NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "calorie_target" integer;--> statement-breakpoint
ALTER TABLE "meal_entries" ADD CONSTRAINT "meal_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "usual_foods" ADD CONSTRAINT "usual_foods_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "water_days" ADD CONSTRAINT "water_days_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meal_entries_user_version_idx" ON "meal_entries" USING btree ("user_id","version");--> statement-breakpoint
CREATE INDEX "usual_foods_user_version_idx" ON "usual_foods" USING btree ("user_id","version");--> statement-breakpoint
CREATE INDEX "water_days_user_version_idx" ON "water_days" USING btree ("user_id","version");
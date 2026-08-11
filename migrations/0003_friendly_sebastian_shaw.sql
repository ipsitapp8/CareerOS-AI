CREATE TABLE "cover_letters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"resume_id" uuid,
	"tone" varchar(32) DEFAULT 'professional' NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "job_description" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "extracted_skills" varchar(100)[];--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "weekly_application_goal" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "data" jsonb;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "template" varchar(32) DEFAULT 'classic' NOT NULL;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "accent_color" varchar(7) DEFAULT '#4f46e5' NOT NULL;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "public_slug" varchar(80);--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "is_public" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "resumes" ADD COLUMN "view_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "cover_letters" ADD CONSTRAINT "cover_letters_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_letters" ADD CONSTRAINT "cover_letters_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_letters" ADD CONSTRAINT "cover_letters_resume_id_resumes_id_fk" FOREIGN KEY ("resume_id") REFERENCES "public"."resumes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_cover_letters_user_created" ON "cover_letters" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "resumes" ADD CONSTRAINT "resumes_public_slug_unique" UNIQUE("public_slug");
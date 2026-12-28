ALTER TABLE "profile_roles" ADD COLUMN "created_at" timestamp(3) DEFAULT now() NOT NULL;
ALTER TABLE "projects" ADD COLUMN "created_at" timestamp(3) DEFAULT now() NOT NULL;
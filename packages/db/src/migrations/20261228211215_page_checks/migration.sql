CREATE TABLE "page_checks" (
	"about" text[] NOT NULL,
	"check_id" uuid NOT NULL,
	"key" text,
	"refused" boolean[],
	"started_at" timestamp(3) NOT NULL,
	"subject" text NOT NULL,
	"user_id" uuid,
	CONSTRAINT "page_checks_pkey" PRIMARY KEY("user_id","key")
);
ALTER TABLE "page_checks" ADD CONSTRAINT "page_checks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
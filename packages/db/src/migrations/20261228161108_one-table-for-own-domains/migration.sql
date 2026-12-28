CREATE TABLE "site_domains" (
	"challenge" text NOT NULL,
	"checked_at" timestamp(3),
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"failing_since" timestamp(3),
	"hostname" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid,
	"proved_at" timestamp(3),
	"remove_owed_at" timestamp(3),
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"user_id" uuid,
	"verified_at" timestamp(3),
	CONSTRAINT "site_domains_owner_check" CHECK (((num_nonnulls(organization_id, user_id) = 1) OR ((num_nonnulls(organization_id, user_id) = 0) AND (remove_owed_at IS NOT NULL))))
);
CREATE UNIQUE INDEX "site_domains_organization_id_key" ON "site_domains" ("organization_id");
CREATE UNIQUE INDEX "site_domains_user_id_key" ON "site_domains" ("user_id");
CREATE UNIQUE INDEX "site_domains_proved_hostname_key" ON "site_domains" ("hostname") WHERE (proved_at IS NOT NULL);
CREATE UNIQUE INDEX "site_domains_verified_hostname_key" ON "site_domains" ("hostname") WHERE (verified_at IS NOT NULL);
ALTER TABLE "site_domains" ADD CONSTRAINT "site_domains_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "site_domains" ADD CONSTRAINT "site_domains_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The ids stay: a sign-in on a company's own domain names the row it was made through.
INSERT INTO "site_domains" ("id", "organization_id", "hostname", "challenge", "checked_at", "created_at", "failing_since", "proved_at", "remove_owed_at", "updated_at", "verified_at")
SELECT "id", "organization_id", "hostname", "challenge", "checked_at", "created_at", "failing_since", "proved_at", "remove_owed_at", "updated_at", "verified_at" FROM "brand_domains";

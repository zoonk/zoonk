-- CreateEnum
CREATE TYPE "BrandSiteState" AS ENUM ('reading', 'ready', 'unreadable', 'needsProof', 'refused');

-- CreateEnum
CREATE TYPE "BrandClaimProof" AS ENUM ('email', 'tag', 'file', 'dns');

-- CreateEnum
CREATE TYPE "BrandClaimOutcome" AS ENUM ('granted', 'kept');

-- CreateEnum
CREATE TYPE "BrandOpeningStatus" AS ENUM ('open', 'closed');

-- CreateEnum
CREATE TYPE "BrandDocumentOrigin" AS ENUM ('site', 'upload', 'github');

-- CreateEnum
CREATE TYPE "BrandDocumentAudience" AS ENUM ('public', 'team');

-- CreateEnum
CREATE TYPE "BrandDocumentTopic" AS ENUM ('product', 'culture');

-- CreateEnum
CREATE TYPE "BrandDocumentState" AS ENUM ('owed', 'reading', 'ready', 'failed');

-- CreateEnum
CREATE TYPE "BrandDocumentProblem" AS ENUM ('blocked', 'notFound', 'empty', 'unsupported', 'tooBig', 'pagesUnread');

-- CreateEnum
CREATE TYPE "BrandBillNoticeKind" AS ENUM ('limitNear', 'limitReached', 'usageJump', 'paymentFailed');

-- CreateEnum
CREATE TYPE "BrandChargeKind" AS ENUM ('ai', 'lesson');

-- AlterEnum
ALTER TYPE "ContentFixUnit" ADD VALUE 'brand_page';
ALTER TYPE "ContentFixUnit" ADD VALUE 'brand_document';
ALTER TYPE "ContentFixUnit" ADD VALUE 'brand_opening';
ALTER TYPE "ContentFixUnit" ADD VALUE 'brand_problem';

-- AlterEnum
ALTER TYPE "FollowUpKind" ADD VALUE 'read_brand_document';
ALTER TYPE "FollowUpKind" ADD VALUE 'write_brand_course';
ALTER TYPE "FollowUpKind" ADD VALUE 'rewrite_lessons';
ALTER TYPE "FollowUpKind" ADD VALUE 'read_jobs_page';

-- DropIndex
DROP INDEX "members_organization_id_idx";

-- AlterTable
ALTER TABLE "ai_calls" ADD COLUMN     "payer_organization_id" UUID;

-- AlterTable
ALTER TABLE "content_fixes" ADD COLUMN     "media_unconfirmed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "organization_id" UUID,
ADD COLUMN     "request_key" TEXT;

-- AlterTable
ALTER TABLE "courses" ADD COLUMN     "archived_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "goals" ADD COLUMN     "brand_opening_id" UUID,
ADD COLUMN     "brand_problem_id" UUID,
ADD COLUMN     "organization_id" UUID;

-- AlterTable
ALTER TABLE "items" ADD COLUMN     "organization_id" UUID,
ADD COLUMN     "team_only" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "learner_sources" ADD COLUMN     "organization_ids" UUID[] DEFAULT ARRAY[]::UUID[];

-- AlterTable
ALTER TABLE "library_chapters" ADD COLUMN     "organization_id" UUID;

-- AlterTable
ALTER TABLE "library_lessons" ADD COLUMN     "organization_id" UUID;

-- AlterTable
ALTER TABLE "media_assets" ADD COLUMN     "organization_id" UUID;

-- AlterTable
ALTER TABLE "onboarding_drafts" ADD COLUMN     "brand_hold_id" UUID,
ADD COLUMN     "brand_problem_id" UUID,
ADD COLUMN     "organization_id" UUID,
ADD COLUMN     "reader_language" VARCHAR(10);

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "archived_at" TIMESTAMP(3),
ADD COLUMN     "customers_know" TEXT;

-- AlterTable
ALTER TABLE "skills" ADD COLUMN     "organization_id" UUID;

-- AlterTable
ALTER TABLE "sources" ADD COLUMN     "organization_id" UUID;

-- AlterTable
ALTER TABLE "usage_records" ADD COLUMN     "sponsor_organization_id" UUID;

-- CreateTable
CREATE TABLE "brand_sites" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "state" "BrandSiteState" NOT NULL DEFAULT 'reading',
    "site_kind" TEXT,
    "run_id" TEXT,
    "color" VARCHAR(7),
    "languages" TEXT[],
    "preview_key" TEXT NOT NULL,
    "claimed_at" TIMESTAMP(3),
    "claim_proof" "BrandClaimProof",
    "removed_at" TIMESTAMP(3),
    "pays_job_prep" BOOLEAN NOT NULL DEFAULT false,
    "monthly_limit_micros" BIGINT,
    "tools_see_team" BOOLEAN NOT NULL DEFAULT false,
    "jobs_url" TEXT,
    "jobs_hash" TEXT,
    "jobs_read_at" TIMESTAMP(3),
    "first_opened_at" TIMESTAMP(3),
    "prospected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_pages" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "question" TEXT NOT NULL,
    "example" TEXT NOT NULL,
    "explorer" JSONB,
    "product_lines" JSONB NOT NULL DEFAULT '[]',
    "edited_at" TIMESTAMP(3),
    "model" TEXT,
    "prompt_version" TEXT,
    "run_id" TEXT,
    "generated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_claim_disputes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "proof" "BrandClaimProof" NOT NULL,
    "outcome" "BrandClaimOutcome",
    "settled_at" TIMESTAMP(3),
    "settled_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_claim_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_domains" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "hostname" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "proved_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "remove_owed_at" TIMESTAMP(3),
    "checked_at" TIMESTAMP(3),
    "failing_since" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_domains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_people" (
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consented_at" TIMESTAMP(3),
    "followed_at" TIMESTAMP(3),
    "follow_agreed_at" TIMESTAMP(3),
    "news_seen_at" TIMESTAMP(3),
    "current_goal_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_people_pkey" PRIMARY KEY ("organization_id","user_id")
);

-- CreateTable
CREATE TABLE "brand_problems" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "identity_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "answerable" BOOLEAN NOT NULL,
    "course_id" UUID,
    "starter_position" SMALLINT,
    "published_at" TIMESTAMP(3),
    "ticket_count" INTEGER NOT NULL DEFAULT 0,
    "model" TEXT,
    "prompt_version" TEXT,
    "run_id" TEXT,
    "generated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "merged_into_id" UUID,

    CONSTRAINT "brand_problems_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_problem_products" (
    "problem_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "line" TEXT NOT NULL,
    "position" SMALLINT NOT NULL,

    CONSTRAINT "brand_problem_products_pkey" PRIMARY KEY ("problem_id","product_id")
);

-- CreateTable
CREATE TABLE "brand_openings" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "place" TEXT,
    "team" TEXT,
    "apply_url" TEXT NOT NULL,
    "posting_url" TEXT,
    "asks" JSONB NOT NULL DEFAULT '[]',
    "applicants_know" TEXT,
    "source_id" UUID,
    "source_hash" TEXT,
    "status" "BrandOpeningStatus" NOT NULL DEFAULT 'open',
    "course_id" UUID,
    "model" TEXT,
    "prompt_version" TEXT,
    "run_id" TEXT,
    "generated_at" TIMESTAMP(3),
    "edited_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_openings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_documents" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "origin" "BrandDocumentOrigin" NOT NULL,
    "audience" "BrandDocumentAudience" NOT NULL DEFAULT 'public',
    "topic" "BrandDocumentTopic" NOT NULL DEFAULT 'product',
    "title" TEXT NOT NULL,
    "url" TEXT,
    "replacement_url" TEXT,
    "replacement_title" TEXT,
    "state" "BrandDocumentState" NOT NULL DEFAULT 'owed',
    "problem" "BrandDocumentProblem",
    "unread_pages" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "pages_read" JSONB,
    "run_id" TEXT,
    "pages_found" INTEGER,
    "read_at" TIMESTAMP(3),
    "next_read_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_document_sources" (
    "document_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_document_sources_pkey" PRIMARY KEY ("document_id","source_id")
);

-- CreateTable
CREATE TABLE "brand_periods" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "reserved_micros" BIGINT NOT NULL DEFAULT 0,
    "settled_micros" BIGINT NOT NULL DEFAULT 0,
    "closed_at" TIMESTAMP(3),
    "billed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_bill_notices" (
    "period_id" UUID NOT NULL,
    "kind" "BrandBillNoticeKind" NOT NULL,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_bill_notices_pkey" PRIMARY KEY ("period_id","kind")
);

-- CreateTable
CREATE TABLE "brand_holds" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "work_key" TEXT NOT NULL,
    "organization_id" UUID NOT NULL,
    "period_id" UUID NOT NULL,
    "user_id" UUID,
    "goal_id" UUID,
    "lesson_id" UUID,
    "held_micros" INTEGER NOT NULL,
    "settled_micros" INTEGER,
    "settled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_charges" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "organization_id" UUID NOT NULL,
    "kind" "BrandChargeKind" NOT NULL,
    "source_key" TEXT NOT NULL,
    "period_id" UUID NOT NULL,
    "amount_micros" INTEGER NOT NULL,
    "lesson_id" UUID,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_guest_spend_days" (
    "organization_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "spent_micros" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "brand_guest_spend_days_pkey" PRIMARY KEY ("organization_id","day")
);

-- CreateTable
CREATE TABLE "brand_guest_shared_days" (
    "day" DATE NOT NULL,
    "spent_micros" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "brand_guest_shared_days_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "brand_handovers" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "hidden_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "dispute_id" UUID,
    "claim_proof" "BrandClaimProof",
    "undone_at" TIMESTAMP(3),
    "swept_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "brand_handovers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "brand_handover_people" (
    "handover_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" TEXT NOT NULL,

    CONSTRAINT "brand_handover_people_pkey" PRIMARY KEY ("handover_id","user_id")
);

-- CreateTable
CREATE TABLE "brand_handover_agreements" (
    "handover_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "consented_at" TIMESTAMP(3),
    "followed_at" TIMESTAMP(3),
    "follow_agreed_at" TIMESTAMP(3),
    "news_seen_at" TIMESTAMP(3),

    CONSTRAINT "brand_handover_agreements_pkey" PRIMARY KEY ("handover_id","user_id")
);

-- CreateTable
CREATE TABLE "chapter_sources" (
    "chapter_id" UUID NOT NULL,
    "source_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chapter_sources_pkey" PRIMARY KEY ("chapter_id","source_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "brand_sites_organization_id_key" ON "brand_sites"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_sites_preview_key_key" ON "brand_sites"("preview_key");

-- CreateIndex
CREATE UNIQUE INDEX "brand_pages_organization_id_language_key" ON "brand_pages"("organization_id", "language");

-- CreateIndex
CREATE INDEX "brand_claim_disputes_organization_id_idx" ON "brand_claim_disputes"("organization_id");

-- CreateIndex
CREATE INDEX "brand_claim_disputes_user_id_idx" ON "brand_claim_disputes"("user_id");

-- CreateIndex
CREATE INDEX "brand_claim_disputes_settled_by_id_idx" ON "brand_claim_disputes"("settled_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_claim_disputes_open_key" ON "brand_claim_disputes"("organization_id", "user_id") WHERE (settled_at IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "brand_domains_organization_id_key" ON "brand_domains"("organization_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_domains_verified_hostname_key" ON "brand_domains"("hostname") WHERE (verified_at IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "brand_domains_proved_hostname_key" ON "brand_domains"("hostname") WHERE (proved_at IS NOT NULL);

-- CreateIndex
CREATE INDEX "brand_people_user_id_idx" ON "brand_people"("user_id");

-- CreateIndex
CREATE INDEX "brand_people_current_goal_id_idx" ON "brand_people"("current_goal_id");

-- CreateIndex
CREATE INDEX "brand_problems_course_id_idx" ON "brand_problems"("course_id");

-- CreateIndex
CREATE INDEX "brand_problems_merged_into_id_idx" ON "brand_problems"("merged_into_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_problems_organization_id_language_identity_key_key" ON "brand_problems"("organization_id", "language", "identity_key");

-- CreateIndex
CREATE INDEX "brand_problem_products_product_id_idx" ON "brand_problem_products"("product_id");

-- CreateIndex
CREATE INDEX "brand_openings_source_id_idx" ON "brand_openings"("source_id");

-- CreateIndex
CREATE INDEX "brand_openings_course_id_idx" ON "brand_openings"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_openings_organization_id_slug_key" ON "brand_openings"("organization_id", "slug");

-- CreateIndex
CREATE INDEX "brand_documents_organization_id_idx" ON "brand_documents"("organization_id");

-- CreateIndex
CREATE INDEX "brand_documents_next_read_at_idx" ON "brand_documents"("next_read_at");

-- CreateIndex
CREATE INDEX "brand_document_sources_source_id_idx" ON "brand_document_sources"("source_id");

-- CreateIndex
CREATE INDEX "brand_periods_organization_id_starts_at_idx" ON "brand_periods"("organization_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "brand_periods_subscription_id_starts_at_key" ON "brand_periods"("subscription_id", "starts_at");

-- CreateIndex
CREATE INDEX "brand_bill_notices_sent_at_idx" ON "brand_bill_notices"("sent_at");

-- CreateIndex
CREATE UNIQUE INDEX "brand_holds_work_key_key" ON "brand_holds"("work_key");

-- CreateIndex
CREATE INDEX "brand_holds_period_id_settled_at_idx" ON "brand_holds"("period_id", "settled_at");

-- CreateIndex
CREATE INDEX "brand_holds_settled_at_created_at_idx" ON "brand_holds"("settled_at", "created_at");

-- CreateIndex
CREATE INDEX "brand_holds_user_id_idx" ON "brand_holds"("user_id");

-- CreateIndex
CREATE INDEX "brand_charges_period_id_kind_idx" ON "brand_charges"("period_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "brand_charges_organization_id_kind_source_key_key" ON "brand_charges"("organization_id", "kind", "source_key");

-- CreateIndex
CREATE UNIQUE INDEX "brand_handovers_hidden_id_key" ON "brand_handovers"("hidden_id");

-- CreateIndex
CREATE UNIQUE INDEX "brand_handovers_dispute_id_key" ON "brand_handovers"("dispute_id");

-- CreateIndex
CREATE INDEX "brand_handovers_organization_id_created_at_idx" ON "brand_handovers"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "brand_handovers_swept_at_created_at_idx" ON "brand_handovers"("swept_at", "created_at");

-- CreateIndex
CREATE INDEX "brand_handover_people_user_id_idx" ON "brand_handover_people"("user_id");

-- CreateIndex
CREATE INDEX "brand_handover_agreements_user_id_idx" ON "brand_handover_agreements"("user_id");

-- CreateIndex
CREATE INDEX "chapter_sources_source_id_idx" ON "chapter_sources"("source_id");

-- CreateIndex
CREATE INDEX "ai_calls_payer_organization_id_created_at_idx" ON "ai_calls"("payer_organization_id", "created_at") WHERE (payer_organization_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "content_fixes_organization_id_status_created_at_idx" ON "content_fixes"("organization_id", "status", "created_at") WHERE (organization_id IS NOT NULL);

-- CreateIndex
CREATE UNIQUE INDEX "content_fixes_organization_id_request_key_key" ON "content_fixes"("organization_id", "request_key");

-- CreateIndex
CREATE INDEX "goals_organization_id_created_at_idx" ON "goals"("organization_id", "created_at") WHERE (organization_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "goals_brand_problem_id_idx" ON "goals"("brand_problem_id") WHERE (brand_problem_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "goals_brand_opening_id_idx" ON "goals"("brand_opening_id") WHERE (brand_opening_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "items_organization_id_idx" ON "items"("organization_id") WHERE (organization_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "library_chapters_organization_id_idx" ON "library_chapters"("organization_id") WHERE (organization_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "library_lessons_organization_id_idx" ON "library_lessons"("organization_id") WHERE (organization_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "media_assets_organization_id_idx" ON "media_assets"("organization_id") WHERE (organization_id IS NOT NULL);

-- One membership per person and company: the strongest role stays, then the oldest row.
DELETE FROM "members"
USING (
  SELECT "id", row_number() OVER (
    PARTITION BY "organization_id", "user_id"
    ORDER BY array_position(ARRAY['owner', 'admin', 'member'], "role") NULLS LAST, "created_at", "id"
  ) AS "place"
  FROM "members"
) AS "ranked"
WHERE "ranked"."id" = "members"."id" AND "ranked"."place" > 1;

-- CreateIndex
CREATE UNIQUE INDEX "members_organization_id_user_id_key" ON "members"("organization_id", "user_id");

-- CreateIndex
CREATE INDEX "onboarding_drafts_organization_id_created_at_idx" ON "onboarding_drafts"("organization_id", "created_at") WHERE (organization_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "onboarding_drafts_brand_problem_id_idx" ON "onboarding_drafts"("brand_problem_id") WHERE (brand_problem_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "skills_organization_id_idx" ON "skills"("organization_id") WHERE (organization_id IS NOT NULL);

-- CreateIndex
CREATE INDEX "sources_organization_id_idx" ON "sources"("organization_id") WHERE (organization_id IS NOT NULL);

-- AddForeignKey
ALTER TABLE "brand_sites" ADD CONSTRAINT "brand_sites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_pages" ADD CONSTRAINT "brand_pages_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_claim_disputes" ADD CONSTRAINT "brand_claim_disputes_settled_by_id_fkey" FOREIGN KEY ("settled_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_domains" ADD CONSTRAINT "brand_domains_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_people" ADD CONSTRAINT "brand_people_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_people" ADD CONSTRAINT "brand_people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_people" ADD CONSTRAINT "brand_people_current_goal_id_fkey" FOREIGN KEY ("current_goal_id") REFERENCES "goals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_problems" ADD CONSTRAINT "brand_problems_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_problems" ADD CONSTRAINT "brand_problems_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_problems" ADD CONSTRAINT "brand_problems_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_problem_products" ADD CONSTRAINT "brand_problem_products_problem_id_fkey" FOREIGN KEY ("problem_id") REFERENCES "brand_problems"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_problem_products" ADD CONSTRAINT "brand_problem_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_openings" ADD CONSTRAINT "brand_openings_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_openings" ADD CONSTRAINT "brand_openings_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_openings" ADD CONSTRAINT "brand_openings_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_documents" ADD CONSTRAINT "brand_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_document_sources" ADD CONSTRAINT "brand_document_sources_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "brand_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_document_sources" ADD CONSTRAINT "brand_document_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_periods" ADD CONSTRAINT "brand_periods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_periods" ADD CONSTRAINT "brand_periods_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_bill_notices" ADD CONSTRAINT "brand_bill_notices_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "brand_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_holds" ADD CONSTRAINT "brand_holds_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "brand_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_charges" ADD CONSTRAINT "brand_charges_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "brand_periods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_guest_spend_days" ADD CONSTRAINT "brand_guest_spend_days_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handovers" ADD CONSTRAINT "brand_handovers_hidden_id_fkey" FOREIGN KEY ("hidden_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handovers" ADD CONSTRAINT "brand_handovers_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handover_people" ADD CONSTRAINT "brand_handover_people_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "brand_handovers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handover_people" ADD CONSTRAINT "brand_handover_people_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handover_agreements" ADD CONSTRAINT "brand_handover_agreements_handover_id_fkey" FOREIGN KEY ("handover_id") REFERENCES "brand_handovers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "brand_handover_agreements" ADD CONSTRAINT "brand_handover_agreements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goals" ADD CONSTRAINT "goals_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goals" ADD CONSTRAINT "goals_brand_problem_id_fkey" FOREIGN KEY ("brand_problem_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goals" ADD CONSTRAINT "goals_brand_opening_id_fkey" FOREIGN KEY ("brand_opening_id") REFERENCES "brand_openings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_chapters" ADD CONSTRAINT "library_chapters_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapter_sources" ADD CONSTRAINT "chapter_sources_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "library_chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapter_sources" ADD CONSTRAINT "chapter_sources_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_lessons" ADD CONSTRAINT "library_lessons_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_drafts" ADD CONSTRAINT "onboarding_drafts_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_drafts" ADD CONSTRAINT "onboarding_drafts_brand_problem_id_fkey" FOREIGN KEY ("brand_problem_id") REFERENCES "brand_problems"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "onboarding_drafts" ADD CONSTRAINT "onboarding_drafts_brand_hold_id_fkey" FOREIGN KEY ("brand_hold_id") REFERENCES "brand_holds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skills" ADD CONSTRAINT "skills_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sources" ADD CONSTRAINT "sources_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A team course teaches no language: spoken audio is stored for one learner or for everyone, never
-- for a team, so its words would be public. Give speech clips a team before dropping this.
ALTER TABLE "courses" ADD CONSTRAINT "courses_team_teaches_no_language" CHECK ("visibility" = 'public' OR "user_id" IS NOT NULL OR "target_language" IS NULL);

-- A company's courses own what was written for them. The `ai` organization is Zoonk's library, whose
-- content keeps no organization.
UPDATE "library_chapters"
SET "organization_id" = "courses"."organization_id"
FROM "courses"
JOIN "organizations" ON "organizations"."id" = "courses"."organization_id"
WHERE "courses"."id" = "library_chapters"."home_course_id" AND "organizations"."slug" <> 'ai';

UPDATE "library_lessons"
SET "organization_id" = "library_chapters"."organization_id"
FROM "library_chapters"
WHERE "library_chapters"."id" = "library_lessons"."home_chapter_id"
  AND "library_chapters"."organization_id" IS NOT NULL;

UPDATE "items"
SET "organization_id" = "library_lessons"."organization_id"
FROM "library_steps"
JOIN "library_lessons" ON "library_lessons"."id" = "library_steps"."lesson_id"
WHERE "library_steps"."item_id" = "items"."id" AND "library_lessons"."organization_id" IS NOT NULL;

-- Public clients that reach a company's page, with no secret: our CLI for companies, by device code,
-- and Cursor, which names itself with a fixed client. Neither can hold a staff scope.
INSERT INTO "oauth_clients" ("client_id", "name", "uri", "token_endpoint_auth_method", "application_type", "require_pkce", "grant_types", "response_types", "redirect_uris", "scopes", "updated_at")
VALUES
  ('zoonk-brands-cli', 'Zoonk command line', NULL, 'none', 'native', true, ARRAY['urn:ietf:params:oauth:grant-type:device_code', 'refresh_token'], ARRAY[]::TEXT[], ARRAY[]::TEXT[], ARRAY['brand:read', 'brand:propose', 'offline_access'], CURRENT_TIMESTAMP),
  ('zoonk-cursor', 'Cursor', 'https://cursor.com', 'none', 'native', true, ARRAY['authorization_code', 'refresh_token'], ARRAY['code'], ARRAY['http://localhost:8787/callback', 'https://www.cursor.com/agents/mcp/oauth/callback', 'cursor://anysphere.cursor-mcp/oauth/callback'], ARRAY['brand:read', 'brand:propose', 'offline_access'], CURRENT_TIMESTAMP);

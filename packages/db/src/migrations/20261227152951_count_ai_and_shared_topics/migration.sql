ALTER TYPE "ContentPiece" ADD VALUE 'topicLesson' BEFORE 'writingTask';--> statement-breakpoint
CREATE TABLE "school_ai_days" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"organization_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"payer" "ContentPayer" NOT NULL,
	"day" date NOT NULL,
	"cost_usd" double precision NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "ai_stop" jsonb;--> statement-breakpoint
GRANT UPDATE (ai_stop) ON schools TO zoonk_schools;--> statement-breakpoint
CREATE UNIQUE INDEX "school_ai_days_organization_id_plan_id_payer_day_key" ON "school_ai_days" ("organization_id","plan_id","payer","day");--> statement-breakpoint
CREATE INDEX "school_ai_days_payer_day_idx" ON "school_ai_days" ("payer","day");--> statement-breakpoint
CREATE INDEX "school_ai_days_plan_id_day_idx" ON "school_ai_days" ("plan_id","day");--> statement-breakpoint
SET ROLE zoonk_schools_owner;--> statement-breakpoint
ALTER TABLE "own_lessons" ADD COLUMN "is_shared" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "own_lessons" ADD COLUMN "lesson_id" uuid;--> statement-breakpoint
ALTER TABLE "own_lessons" ADD COLUMN "language" varchar(10);--> statement-breakpoint
ALTER TABLE "own_lessons" ADD COLUMN "stage" "ContentStage";--> statement-breakpoint
RESET ROLE;

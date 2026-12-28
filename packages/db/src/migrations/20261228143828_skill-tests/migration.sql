CREATE TABLE "skill_tests" (
	"asked" smallint NOT NULL,
	"conversation_id" uuid,
	"course_id" uuid,
	"course_level" "CourseLevel",
	"due_at" timestamp(3) NOT NULL,
	"finished_at" timestamp(3),
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"key" text NOT NULL,
	"kind" "CertificateKind" NOT NULL,
	"language" varchar(10) NOT NULL,
	"level" varchar(2),
	"minutes" smallint NOT NULL,
	"passed" boolean,
	"profile_skill_id" uuid,
	"questions" jsonb NOT NULL,
	"right" smallint,
	"started_at" timestamp(3) NOT NULL,
	"target_language" varchar(10),
	"user_id" uuid NOT NULL
);

ALTER TABLE "certificates" ADD COLUMN "completed_at" timestamp(3);
ALTER TABLE "certificates" ADD COLUMN "tested_at" timestamp(3);
ALTER TABLE "item_sets" ADD COLUMN "held_for" text;
ALTER TABLE "items" ADD COLUMN "held_for" text;
ALTER TABLE "certificates" ALTER COLUMN "completed_on" DROP NOT NULL;
CREATE UNIQUE INDEX "skill_tests_open_key" ON "skill_tests" ("user_id","kind","key") WHERE finished_at IS NULL;
CREATE UNIQUE INDEX "skill_tests_conversation_id_key" ON "skill_tests" ("conversation_id");
CREATE INDEX "skill_tests_history_idx" ON "skill_tests" ("user_id","kind","key","started_at");
ALTER TABLE "skill_tests" ADD CONSTRAINT "skill_tests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "skill_tests" ADD CONSTRAINT "skill_tests_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "language_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
UPDATE certificates SET completed_at = created_at;
UPDATE items SET held_for = 'mock' WHERE mock_only;
UPDATE item_sets SET held_for = 'mock' WHERE mock_only;

CREATE FUNCTION keep_mock_reserve() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.mock_only AND NEW.held_for IS NULL THEN NEW.held_for = 'mock'; END IF;
  NEW.mock_only = NEW.held_for IS NOT NULL;
  RETURN NEW;
END;
$$;
CREATE TRIGGER keep_mock_reserve BEFORE INSERT ON items FOR EACH ROW EXECUTE FUNCTION keep_mock_reserve();
CREATE TRIGGER keep_mock_reserve BEFORE INSERT ON item_sets FOR EACH ROW EXECUTE FUNCTION keep_mock_reserve();

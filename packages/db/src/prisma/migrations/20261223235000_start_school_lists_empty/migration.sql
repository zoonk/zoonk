-- A list nobody filled was null, which neither "is it empty" nor "does it have" finds: work given to a
-- whole class was hidden from its own students.
SET ROLE zoonk_schools_owner;

ALTER TABLE "assignments" ALTER COLUMN "enrollment_ids" SET DEFAULT ARRAY[]::UUID[];
ALTER TABLE "attendance_rolls" ALTER COLUMN "expected" SET DEFAULT ARRAY[]::UUID[];
ALTER TABLE "class_sessions" ALTER COLUMN "taught_item_ids" SET DEFAULT ARRAY[]::UUID[];
ALTER TABLE "curriculum_item_lessons" ALTER COLUMN "parts" SET DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "curriculum_items" ALTER COLUMN "other_codes" SET DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "grade_keys" SET DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "subject_keys" SET DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "school_classes" ALTER COLUMN "grade_keys" SET DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "school_people" ALTER COLUMN "languages" SET DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "teaching_plans" ALTER COLUMN "item_ids" SET DEFAULT ARRAY[]::UUID[];
ALTER TABLE "term_results" ALTER COLUMN "present" SET DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "works" ALTER COLUMN "file_urls" SET DEFAULT ARRAY[]::TEXT[];

RESET ROLE;

ALTER TABLE "official_schools" ALTER COLUMN "stages" SET DEFAULT ARRAY[]::TEXT[];

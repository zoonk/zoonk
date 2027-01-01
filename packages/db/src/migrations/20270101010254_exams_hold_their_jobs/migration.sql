-- An exam is what people call it ("Concurso do Banco Central"). Each job, phase or paper of it is a
-- reading of a notice, which until now was an exam of its own, with its own public page.
CREATE TABLE "exams" (
	"country" varchar(2) NOT NULL,
	"created_at" timestamp(3) DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT uuidv7(),
	"identity_key" text NOT NULL,
	"language" varchar(10) NOT NULL,
	"merged_into_id" uuid,
	"name" text NOT NULL,
	"owner_id" uuid,
	"updated_at" timestamp(3) DEFAULT now() NOT NULL,
	"visibility" "LibraryVisibility" DEFAULT 'public'::"LibraryVisibility" NOT NULL
);
ALTER TABLE "courses" DROP CONSTRAINT "courses_exam_blueprint_id_fkey", DROP CONSTRAINT "courses_exam_page_has_exam", ADD COLUMN "exam_id" uuid;
ALTER TABLE "goals" ADD COLUMN "exam_id" uuid;
ALTER TABLE "exam_blueprints" ADD COLUMN "exam_id" uuid, ADD COLUMN "role_key" text DEFAULT '' NOT NULL, ALTER COLUMN "identity_key" DROP NOT NULL, ALTER COLUMN "name" DROP NOT NULL, ALTER COLUMN "country" DROP NOT NULL;
DROP INDEX "courses_exam_blueprint_id_language_key";
DROP INDEX "exam_blueprints_language_identity_key_key";
DROP INDEX "exam_blueprints_search_idx";

-- `normalizeIdentityText`, for the rows below and those the release this replaces still writes.
CREATE FUNCTION exam_words_key("value" text) RETURNS text
LANGUAGE sql IMMUTABLE AS $function$
  SELECT btrim(regexp_replace(lower(regexp_replace(
    replace(normalize(regexp_replace(normalize("value", NFD), '[\u0300-\u036F]', '', 'g'), NFC), '+', ' plus '),
    '([[:alnum:]])#', '\1 sharp ', 'g'
  )), '[^[:alnum:]]+', '-', 'g'), '-')
$function$;

-- A reading with no role already had its exam's key.
CREATE FUNCTION exam_key_of("reading" exam_blueprints) RETURNS text
LANGUAGE sql IMMUTABLE AS $function$
  SELECT CASE
    WHEN coalesce("reading"."role", '') = '' THEN "reading"."identity_key"
    ELSE CASE WHEN "reading"."owner_id" IS NULL THEN '' ELSE 'private:' || "reading"."owner_id" || ':' END
      || "reading"."country" || ':' || exam_words_key("reading"."name")
  END
$function$;

INSERT INTO "exams" ("country", "created_at", "identity_key", "language", "name", "owner_id", "visibility")
SELECT DISTINCT ON (exam_key_of(reading)) reading."country", reading."created_at", exam_key_of(reading),
  reading."language", reading."name", reading."owner_id", reading."visibility"
FROM "exam_blueprints" reading
ORDER BY exam_key_of(reading), coalesce(reading."role", '') <> '', reading."created_at";

UPDATE "exam_blueprints" reading
SET "exam_id" = exam."id", "role_key" = exam_words_key(coalesce(reading."role", ''))
FROM "exams" exam
WHERE exam."identity_key" = exam_key_of(reading);

ALTER TABLE "exam_blueprints" ALTER COLUMN "exam_id" SET NOT NULL;

UPDATE "goals" SET "exam_id" = reading."exam_id"
FROM "exam_blueprints" reading
WHERE reading."id" = "goals"."exam_blueprint_id";

-- One page a language stays, at its address and under the exam's name alone: one people can already
-- open, then the whole notice's, then the first made. The others lead to it. One that now stands for several jobs is written again.
WITH pages AS (
  SELECT page."id", reading."exam_id",
    coalesce(words."words" ->> reading."name", reading."name") AS "title",
    first_value(page."id") OVER (
      PARTITION BY reading."exam_id", page."language"
      ORDER BY NOT page."is_published", coalesce(reading."role", '') <> '', page."created_at", page."id"
    ) AS "kept_id",
    (SELECT count(DISTINCT job."role_key") > 1 FROM "exam_blueprints" job WHERE job."exam_id" = reading."exam_id") AS "has_jobs"
  FROM "courses" page
  JOIN "exam_blueprints" reading ON reading."id" = page."exam_blueprint_id"
  LEFT JOIN "exam_blueprint_words" words
    ON words."exam_blueprint_id" = reading."id" AND words."language" = split_part(page."language", '-', 1)
)
UPDATE "courses" page
SET "details_run_id" = CASE WHEN pages."has_jobs" THEN NULL ELSE page."details_run_id" END,
  "exam_id" = CASE WHEN pages."id" = pages."kept_id" THEN pages."exam_id" END,
  "listed_as_id" = CASE WHEN pages."id" = pages."kept_id" THEN page."listed_as_id" ELSE pages."kept_id" END,
  "title" = pages."title",
  "normalized_title" = btrim(regexp_replace(lower(normalize(
    regexp_replace(normalize(pages."title", NFD), '[\u0300-\u036F]', '', 'g'), NFC)), '\s+', ' ', 'g'))
FROM pages
WHERE pages."id" = page."id";

-- The pages that stay are each other's translations, and a retired one is nobody's.
UPDATE "courses" page SET "family_id" = CASE WHEN page."exam_id" IS NULL THEN NULL ELSE (
  SELECT kept."family_id" FROM "courses" kept
  WHERE kept."exam_id" = page."exam_id" AND kept."family_id" IS NOT NULL
  ORDER BY kept."created_at", kept."id" LIMIT 1
) END
WHERE page."exam_blueprint_id" IS NOT NULL;

CREATE UNIQUE INDEX "exams_identity_key_key" ON "exams" ("identity_key");
CREATE INDEX "exams_merged_into_id_idx" ON "exams" ("merged_into_id");
CREATE INDEX "exams_owner_id_idx" ON "exams" ("owner_id");
CREATE INDEX "exams_search_idx" ON "exams" USING gin (library_search_vector((language)::text, ARRAY[name, replace(identity_key, '-'::text, ' '::text)])) WHERE (visibility = 'public'::"LibraryVisibility");
CREATE UNIQUE INDEX "exam_blueprints_exam_id_language_role_key_key" ON "exam_blueprints" ("exam_id","language","role_key");
CREATE UNIQUE INDEX "courses_exam_id_language_key" ON "courses" ("exam_id","language");
CREATE INDEX "goals_exam_id_idx" ON "goals" ("exam_id");
ALTER TABLE "exams" ADD CONSTRAINT "exams_merged_into_id_fkey" FOREIGN KEY ("merged_into_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE, ADD CONSTRAINT "exams_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "exam_blueprints" ADD CONSTRAINT "exam_blueprints_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "goals" ADD CONSTRAINT "goals_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "courses" ADD CONSTRAINT "courses_exam_id_fkey" FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE RESTRICT ON UPDATE CASCADE, ADD CONSTRAINT "courses_exam_page_has_exam" CHECK (CASE WHEN format = 'exam'::"CourseFormat" THEN exam_id IS NOT NULL OR listed_as_id IS NOT NULL OR exam_blueprint_id IS NOT NULL ELSE exam_id IS NULL AND exam_blueprint_id IS NULL END);

-- A goal's exam is always its notice's, whoever links it or moves the notice to another exam.
CREATE FUNCTION keep_goal_exam() RETURNS trigger
LANGUAGE plpgsql AS $function$
BEGIN
  SELECT "exam_id" INTO NEW."exam_id" FROM "exam_blueprints" WHERE "id" = NEW."exam_blueprint_id";
  RETURN NEW;
END;
$function$;
CREATE TRIGGER goal_exam_kept BEFORE INSERT OR UPDATE OF exam_blueprint_id, exam_id ON "goals" FOR EACH ROW WHEN (NEW.exam_blueprint_id IS NOT NULL) EXECUTE FUNCTION keep_goal_exam();

CREATE FUNCTION move_reading_goals() RETURNS trigger
LANGUAGE plpgsql AS $function$
BEGIN
  UPDATE "goals" SET "exam_id" = NEW."exam_id" WHERE "exam_blueprint_id" = NEW."id";
  RETURN NULL;
END;
$function$;
CREATE TRIGGER reading_goals_moved AFTER UPDATE OF exam_id ON "exam_blueprints" FOR EACH ROW WHEN (OLD.exam_id IS DISTINCT FROM NEW.exam_id) EXECUTE FUNCTION move_reading_goals();

-- Each reading's words translate its exam's name too.
CREATE FUNCTION owe_renamed_exam_wording() RETURNS trigger
LANGUAGE plpgsql AS $function$
BEGIN
  UPDATE "exam_blueprint_words" words SET "wording_due" = true
  FROM "exam_blueprints" reading
  WHERE reading."exam_id" = NEW."id" AND words."exam_blueprint_id" = reading."id"
    AND words."registered" AND NOT words."wording_due";
  RETURN NULL;
END;
$function$;
CREATE TRIGGER renamed_exam_wording AFTER UPDATE OF name ON "exams" FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name) EXECUTE FUNCTION owe_renamed_exam_wording();
DROP TRIGGER changed_exam_wording ON "exam_blueprints";
CREATE TRIGGER changed_exam_wording AFTER UPDATE OF role, language, exam_id, edition, structure, topic_frequency ON "exam_blueprints" FOR EACH ROW WHEN (OLD.role IS DISTINCT FROM NEW.role OR OLD.language IS DISTINCT FROM NEW.language OR OLD.exam_id IS DISTINCT FROM NEW.exam_id OR OLD.edition IS DISTINCT FROM NEW.edition OR OLD.structure IS DISTINCT FROM NEW.structure OR OLD.topic_frequency IS DISTINCT FROM NEW.topic_frequency) EXECUTE FUNCTION owe_changed_exam_wording();

-- While the new release goes live, the one it replaces still writes readings by their name and pages
-- by their notice, reads the name of what the new one writes, and gives a guest's readings to their
-- account without the exams. These three, `exam_key_of` and `exam_words_key` go with the unused columns.
CREATE FUNCTION join_written_exam() RETURNS trigger
LANGUAGE plpgsql AS $function$
DECLARE
  "key" text;
BEGIN
  IF NEW."exam_id" IS NULL THEN
    "key" := exam_key_of(NEW);
    INSERT INTO "exams" ("country", "identity_key", "language", "name", "owner_id", "visibility")
    VALUES (NEW."country", "key", NEW."language", NEW."name", NEW."owner_id", NEW."visibility")
    ON CONFLICT DO NOTHING;
    SELECT coalesce("merged_into_id", "id") INTO NEW."exam_id" FROM "exams" WHERE "identity_key" = "key";
    NEW."role_key" := exam_words_key(coalesce(NEW."role", ''));
  ELSIF NEW."name" IS NULL THEN
    SELECT "country", "name", "identity_key" || CASE WHEN NEW."role_key" = '' THEN '' ELSE '-' || NEW."role_key" END
    INTO NEW."country", NEW."name", NEW."identity_key"
    FROM "exams" WHERE "id" = NEW."exam_id";
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER written_exam_joined BEFORE INSERT ON "exam_blueprints" FOR EACH ROW EXECUTE FUNCTION join_written_exam();

CREATE FUNCTION join_made_page() RETURNS trigger
LANGUAGE plpgsql AS $function$
BEGIN
  SELECT "exam_id" INTO NEW."exam_id" FROM "exam_blueprints" WHERE "id" = NEW."exam_blueprint_id";
  SELECT "id" INTO NEW."listed_as_id" FROM "courses" WHERE "exam_id" = NEW."exam_id" AND "language" = NEW."language";
  IF NEW."listed_as_id" IS NOT NULL THEN
    NEW."exam_id" := NULL;
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER made_page_joined BEFORE INSERT ON "courses" FOR EACH ROW WHEN (NEW.exam_id IS NULL AND NEW.exam_blueprint_id IS NOT NULL) EXECUTE FUNCTION join_made_page();

CREATE FUNCTION move_reading_exam() RETURNS trigger
LANGUAGE plpgsql AS $function$
BEGIN
  UPDATE "exams" moved SET "owner_id" = NEW."owner_id",
    "identity_key" = CASE
      WHEN EXISTS (
        SELECT 1 FROM "exams" taken
        WHERE taken."identity_key" = replace(moved."identity_key", OLD."owner_id"::text, NEW."owner_id"::text)
      ) THEN moved."identity_key"
      ELSE replace(moved."identity_key", OLD."owner_id"::text, NEW."owner_id"::text)
    END
  WHERE moved."id" = NEW."exam_id" AND moved."owner_id" = OLD."owner_id";
  RETURN NULL;
END;
$function$;
CREATE TRIGGER reading_exam_moved AFTER UPDATE OF owner_id ON "exam_blueprints" FOR EACH ROW WHEN (OLD.owner_id IS NOT NULL AND NEW.owner_id IS NOT NULL AND OLD.owner_id <> NEW.owner_id) EXECUTE FUNCTION move_reading_exam();

BEGIN;

-- AlterTable
ALTER TABLE "exam_skill_graphs" ADD COLUMN     "language" VARCHAR(10);

-- Every graph kept so far was written in its notice's language.
UPDATE "exam_skill_graphs" AS graph
SET "language" = lower(split_part(replace(blueprint.language,'_','-'), '-', 1))
FROM "exam_blueprints" AS blueprint
WHERE blueprint."id" = graph."exam_blueprint_id";

-- CreateTable
CREATE TABLE "exam_blueprint_words" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "exam_blueprint_id" UUID NOT NULL,
    "language" VARCHAR(10) NOT NULL,
    "registered" BOOLEAN NOT NULL DEFAULT true,
    "wording_due" BOOLEAN NOT NULL DEFAULT false,
    "wording_owner" UUID,
    "wording_failed_at" TIMESTAMP(3),
    "wording_input" TEXT,
    "worded_at" TIMESTAMP(3),
    "words" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exam_blueprint_words_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "exam_blueprint_words_exam_blueprint_id_language_key" ON "exam_blueprint_words"("exam_blueprint_id", "language");

-- CreateIndex
CREATE UNIQUE INDEX "exam_skill_graphs_exam_blueprint_id_language_key" ON "exam_skill_graphs"("exam_blueprint_id", "language");

-- AddForeignKey
ALTER TABLE "exam_blueprint_words" ADD CONSTRAINT "exam_blueprint_words_exam_blueprint_id_fkey" FOREIGN KEY ("exam_blueprint_id") REFERENCES "exam_blueprints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A direct notice edit owes wording even when its timestamp matches the last translation.
CREATE FUNCTION owe_changed_exam_wording() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE exam_blueprint_words SET wording_due = true
  WHERE exam_blueprint_id = NEW.id AND registered AND NOT wording_due;
  RETURN NULL;
END;
$$;
CREATE TRIGGER changed_exam_wording AFTER UPDATE OF name, role, language, edition, structure, topic_frequency ON exam_blueprints
FOR EACH ROW WHEN ((OLD.name, OLD.role, OLD.language, OLD.edition, OLD.structure, OLD.topic_frequency)
  IS DISTINCT FROM (NEW.name, NEW.role, NEW.language, NEW.edition, NEW.structure, NEW.topic_frequency))
EXECUTE FUNCTION owe_changed_exam_wording();

ALTER TABLE exam_skill_graphs RENAME TO localized_exam_skill_graphs;
DROP INDEX IF EXISTS exam_skill_graphs_exam_blueprint_id_key;
ALTER TABLE localized_exam_skill_graphs RENAME CONSTRAINT exam_skill_graphs_pkey TO localized_exam_skill_graphs_pkey;
ALTER TABLE localized_exam_skill_graphs RENAME CONSTRAINT exam_skill_graphs_exam_blueprint_id_fkey TO localized_exam_skill_graphs_exam_blueprint_id_fkey;
ALTER TABLE localized_exam_skill_graphs RENAME CONSTRAINT exam_skill_graphs_primary_course_id_fkey TO localized_exam_skill_graphs_primary_course_id_fkey;
ALTER INDEX exam_skill_graphs_primary_course_id_idx RENAME TO localized_exam_skill_graphs_primary_course_id_idx;
ALTER INDEX exam_skill_graphs_exam_blueprint_id_language_key RENAME TO localized_exam_skill_graphs_exam_blueprint_id_language_key;

-- Writes from the previous release omit the language. Fill it before checking uniqueness.
CREATE FUNCTION set_exam_graph_document_language() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT lower(split_part(replace(language,'_','-'), '-', 1)) INTO STRICT NEW.language FROM exam_blueprints WHERE id = NEW.exam_blueprint_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER exam_graph_document_language BEFORE INSERT OR UPDATE OF language ON localized_exam_skill_graphs
FOR EACH ROW WHEN (NEW.language IS NULL) EXECUTE FUNCTION set_exam_graph_document_language();

CREATE VIEW exam_skill_graphs AS SELECT g.* FROM localized_exam_skill_graphs g
WHERE g.language = (SELECT lower(split_part(replace(b.language,'_','-'), '-', 1)) FROM exam_blueprints b WHERE b.id = g.exam_blueprint_id)
WITH LOCAL CHECK OPTION;

INSERT INTO exam_blueprint_words (exam_blueprint_id, language, registered, words)
SELECT b.id, t.key, false, jsonb_object_agg(rule->>'text', t.value)
FROM exam_blueprints b
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(b.structure->'rules') = 'array' THEN b.structure->'rules' ELSE '[]' END) rule
CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(rule->'translations') = 'object' THEN rule->'translations' ELSE '{}' END) t
WHERE t.key IN ('en','es','pt','fr','de','it','ja','ko','tr','pl')
  AND jsonb_typeof(t.value) = 'string' AND trim(t.value #>> '{}') <> ''
  AND rule->>'text' IS NOT NULL AND t.key <> lower(split_part(replace(b.language,'_','-'), '-', 1))
GROUP BY b.id, t.key
ON CONFLICT (exam_blueprint_id, language) DO UPDATE SET words = EXCLUDED.words || exam_blueprint_words.words;

INSERT INTO exam_blueprint_words (exam_blueprint_id, language)
SELECT DISTINCT b.id, lower(split_part(replace(g.language,'_','-'), '-', 1))
FROM goals g JOIN exam_blueprints b ON b.id = g.exam_blueprint_id
WHERE lower(split_part(replace(g.language,'_','-'), '-', 1)) IN ('en','es','pt','fr','de','it','ja','ko','tr','pl')
  AND lower(split_part(replace(g.language,'_','-'), '-', 1)) <> lower(split_part(replace(b.language,'_','-'), '-', 1))
ON CONFLICT (exam_blueprint_id, language) DO UPDATE SET registered = true;

ALTER TYPE "FollowUpKind" ADD VALUE 'place_exam_skills';

COMMIT;

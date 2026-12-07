BEGIN;

ALTER TABLE exam_skill_graphs RENAME TO localized_exam_skill_graphs;
DROP INDEX IF EXISTS exam_skill_graphs_exam_blueprint_id_key;
ALTER TABLE localized_exam_skill_graphs RENAME CONSTRAINT exam_skill_graphs_pkey TO localized_exam_skill_graphs_pkey;
ALTER TABLE localized_exam_skill_graphs RENAME CONSTRAINT exam_skill_graphs_exam_blueprint_id_fkey TO localized_exam_skill_graphs_exam_blueprint_id_fkey;
ALTER TABLE localized_exam_skill_graphs RENAME CONSTRAINT exam_skill_graphs_primary_course_id_fkey TO localized_exam_skill_graphs_primary_course_id_fkey;
ALTER INDEX exam_skill_graphs_primary_course_id_idx RENAME TO localized_exam_skill_graphs_primary_course_id_idx;
ALTER INDEX exam_skill_graphs_exam_blueprint_id_language_key RENAME TO localized_exam_skill_graphs_exam_blueprint_id_language_key;

UPDATE localized_exam_skill_graphs g SET language = lower(split_part(b.language, '-', 1))
FROM exam_blueprints b WHERE b.id = g.exam_blueprint_id AND g.language IS DISTINCT FROM lower(split_part(b.language, '-', 1));

-- Writes from the previous release omit the language. Fill it before checking uniqueness.
CREATE FUNCTION set_exam_graph_document_language() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT lower(split_part(language, '-', 1)) INTO STRICT NEW.language FROM exam_blueprints WHERE id = NEW.exam_blueprint_id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER exam_graph_document_language BEFORE INSERT OR UPDATE OF language ON localized_exam_skill_graphs
FOR EACH ROW WHEN (NEW.language IS NULL) EXECUTE FUNCTION set_exam_graph_document_language();

CREATE VIEW exam_skill_graphs AS SELECT g.* FROM localized_exam_skill_graphs g
WHERE g.language = (SELECT lower(split_part(b.language, '-', 1)) FROM exam_blueprints b WHERE b.id = g.exam_blueprint_id)
WITH LOCAL CHECK OPTION;

ALTER TABLE exam_blueprint_words DROP COLUMN repaired_goal_ids, ADD COLUMN worded_at TIMESTAMP(3);

INSERT INTO exam_blueprint_words (exam_blueprint_id, language, words)
SELECT b.id, t.key, jsonb_object_agg(rule->>'text', t.value)
FROM exam_blueprints b
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(b.structure->'rules') = 'array' THEN b.structure->'rules' ELSE '[]' END) rule
CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof(rule->'translations') = 'object' THEN rule->'translations' ELSE '{}' END) t
WHERE t.key IN ('en','es','pt','fr','de','it','ja','ko','tr','pl')
  AND jsonb_typeof(t.value) = 'string' AND trim(t.value #>> '{}') <> ''
  AND rule->>'text' IS NOT NULL AND t.key <> lower(split_part(b.language, '-', 1))
GROUP BY b.id, t.key
ON CONFLICT (exam_blueprint_id, language) DO UPDATE SET words = EXCLUDED.words || exam_blueprint_words.words;

INSERT INTO exam_blueprint_words (exam_blueprint_id, language)
SELECT DISTINCT b.id, lower(split_part(g.language, '-', 1))
FROM goals g JOIN exam_blueprints b ON b.id = g.exam_blueprint_id
WHERE lower(split_part(g.language, '-', 1)) IN ('en','es','pt','fr','de','it','ja','ko','tr','pl')
  AND lower(split_part(g.language, '-', 1)) <> lower(split_part(b.language, '-', 1))
ON CONFLICT DO NOTHING;

COMMIT;

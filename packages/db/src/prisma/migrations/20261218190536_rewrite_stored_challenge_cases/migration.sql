-- Challenge cases stored before cases played one screen at a time still carry a variant, a deadline,
-- meters and skills, and choices with meter effects and a list of notes. Each choice keeps the note
-- that says what to improve, else its first. v2.11.2 reads both shapes, so it serves throughout.
-- One transaction that rewrites the fixes first: a fix approved meanwhile waits for the commit, or
-- commits first and its new screens are rewritten below.
BEGIN;

CREATE FUNCTION pg_temp.current_choice(choice JSONB) RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN jsonb_typeof(choice) = 'object' AND choice ? 'notes' THEN
      (choice - 'effects' - 'notes') || COALESCE((
        SELECT jsonb_build_object('note', note - 'kind' - 'skill')
        FROM jsonb_array_elements(
          CASE WHEN jsonb_typeof(choice -> 'notes') = 'array' THEN choice -> 'notes' ELSE '[]' END
        ) WITH ORDINALITY AS n (note, position)
        WHERE jsonb_typeof(note) = 'object'
        ORDER BY note ->> 'kind' IS DISTINCT FROM 'improve', position
        LIMIT 1
      ), '{}')
    ELSE choice
  END
$$;

CREATE FUNCTION pg_temp.current_case(content JSONB) RETURNS JSONB LANGUAGE sql IMMUTABLE AS $$
  SELECT (content - 'variant' - 'deadline' - 'meters' - 'skills') || jsonb_build_object('nodes', (
    SELECT COALESCE(jsonb_agg(
      CASE
        WHEN jsonb_typeof(node -> 'choices') = 'array' THEN jsonb_set(node, '{choices}', (
          SELECT COALESCE(jsonb_agg(pg_temp.current_choice(choice) ORDER BY choice_position), '[]')
          FROM jsonb_array_elements(node -> 'choices') WITH ORDINALITY AS c (choice, choice_position)
        ))
        ELSE node
      END
      ORDER BY node_position
    ), '[]')
    FROM jsonb_array_elements(content -> 'nodes') WITH ORDINALITY AS n (node, node_position)
  ))
$$;

-- A fix's stored before and after hold whole cases, in a Step's content or a lesson's screens and
-- their variants; approving or reverting one compares or writes them back.
CREATE FUNCTION pg_temp.current_cases(value JSONB) RETURNS JSONB LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF jsonb_typeof(value) = 'object' AND value ? 'startNodeId' AND jsonb_typeof(value -> 'nodes') = 'array' THEN
    RETURN pg_temp.current_case(value);
  ELSIF jsonb_typeof(value) = 'object' THEN
    RETURN (
      SELECT COALESCE(jsonb_object_agg(key, pg_temp.current_cases(child)), '{}')
      FROM jsonb_each(value) AS e (key, child)
    );
  ELSIF jsonb_typeof(value) = 'array' THEN
    RETURN (
      SELECT COALESCE(jsonb_agg(pg_temp.current_cases(child) ORDER BY position), '[]')
      FROM jsonb_array_elements(value) WITH ORDINALITY AS a (child, position)
    );
  END IF;

  RETURN value;
END
$$;

UPDATE "content_fixes" SET "changes" = pg_temp.current_cases("changes")
WHERE "changes"::text LIKE '%"startNodeId"%';

UPDATE "library_steps" SET "content" = pg_temp.current_case("content")
WHERE "kind" = 'challenge' AND jsonb_typeof("content" -> 'nodes') = 'array';

UPDATE "step_variants" SET "content" = pg_temp.current_case("content")
WHERE jsonb_typeof("content" -> 'nodes') = 'array'
  AND "step_id" IN (SELECT "id" FROM "library_steps" WHERE "kind" = 'challenge');

DROP FUNCTION pg_temp.current_cases(JSONB);
DROP FUNCTION pg_temp.current_case(JSONB);
DROP FUNCTION pg_temp.current_choice(JSONB);
COMMIT;

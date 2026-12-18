-- Plans no longer ask which tools a learner has. A change that only recorded a tool choice has
-- nothing left to show or undo, and the per-tool lesson versions it asked for are no longer served.
DELETE FROM "plan_changes"
WHERE jsonb_path_exists("payload", '$.operations[*] ? (@.kind == "setTools")');

UPDATE "plans"
SET "settings" = "settings" - 'tools'
WHERE "settings" ? 'tools';

DELETE FROM "step_variants" WHERE "kind" = 'tool';

DELETE FROM "step_variant_generations" WHERE "kind" = 'tool';

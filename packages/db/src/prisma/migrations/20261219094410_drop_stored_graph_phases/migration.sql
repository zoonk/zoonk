-- Round titles stopped being read when plans became numbered stages (v2.11.0); the key left in
-- stored graphs made a staff setGraph fix of the graph as stored refuse it.
UPDATE "localized_exam_skill_graphs" SET "graph" = "graph" - 'phases' WHERE "graph" ? 'phases';
UPDATE "language_skill_graphs" SET "graph" = "graph" - 'phases' WHERE "graph" ? 'phases';

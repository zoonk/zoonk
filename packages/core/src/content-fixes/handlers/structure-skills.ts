import { matching, sql, tables } from "@zoonk/db";
import { writeSkillsPrerequisites } from "../../library/skills/create-skill";
import { collectionHandler, collectionIds, sharedProblem } from "./collection-handler";

const rules =
  "Every skill exists, is public, unmerged, with no owner and shares the language and target language. Kept memberships keep createdAt. Plans refresh on their next planning write; learner history stays.";

export const chapterSkills = collectionHandler({
  load: async (db, id, value) => {
    const after = collectionIds.parse(value);

    const [row, skills] = await Promise.all([
      db.query.chapters.findFirst({
        where: { id },
        with: { goalSkills: { orderBy: { skillId: "asc" } } },
      }),
      db.query.skills.findMany({ where: { id: { in: [...after] } } }),
    ]);

    return (
      row && {
        before: row.goalSkills.map((skill) => skill.skillId),
        problem: sharedProblem(row, skills, after),
        roots: {
          chapterIds: [id],
          skillIds: [...new Set([...after, ...row.goalSkills.map((skill) => skill.skillId)])],
        },
        unit: { id, kind: "chapter" },
      }
    );
  },
  model: "Chapter",
  op: "setSkills",
  rules: `setSkills: [skillId, …], the final skills. ${rules}`,
  schema: collectionIds.transform((ids) => ids.toSorted()),
  table: "library_chapters",
  write: async (tx, id, value) => {
    const skillIds = collectionIds.parse(value);

    await tx
      .delete(tables.chapterSkills)
      .where(matching.chapterSkills({ chapterId: id, skillId: { notIn: [...skillIds] } }));

    if (skillIds.length > 0) {
      await tx
        .insert(tables.chapterSkills)
        .values(skillIds.map((skillId) => ({ chapterId: id, skillId })))
        .onConflictDoNothing();
    }
  },
});

export const lessonSkills = collectionHandler({
  example: {
    id: "00000000-0000-4000-8000-000000000001",
    model: "Lesson",
    setSkills: ["00000000-0000-4000-8000-000000000002"],
  },
  load: async (db, id, value) => {
    const after = collectionIds.parse(value);

    const [row, skills] = await Promise.all([
      db.query.lessons.findFirst({
        where: { id },
        with: { skills: { orderBy: { skillId: "asc" } } },
      }),
      db.query.skills.findMany({ where: { id: { in: [...after] } } }),
    ]);

    return (
      row && {
        before: row.skills.map((skill) => skill.skillId),
        problem: sharedProblem(row, skills, after),
        roots: {
          lessonIds: [id],
          skillIds: [...new Set([...after, ...row.skills.map((skill) => skill.skillId)])],
        },
        unit: { id, kind: "lesson" },
      }
    );
  },
  model: "Lesson",
  op: "setSkills",
  rules: `setSkills: [skillId, …], the final skills. ${rules}`,
  schema: collectionIds.transform((ids) => ids.toSorted()),
  table: "library_lessons",
  write: async (tx, id, value) => {
    const skillIds = collectionIds.parse(value);

    await tx
      .delete(tables.lessonSkills)
      .where(matching.lessonSkills({ lessonId: id, skillId: { notIn: [...skillIds] } }));

    if (skillIds.length > 0) {
      await tx
        .insert(tables.lessonSkills)
        .values(skillIds.map((skillId) => ({ lessonId: id, skillId })))
        .onConflictDoNothing();
    }
  },
});

export const skillPrerequisites = collectionHandler({
  load: async (db, id, value) => {
    const after = collectionIds.parse(value);

    const [row, skills] = await Promise.all([
      db.query.skills.findFirst({
        where: { id },
        with: { prerequisites: { orderBy: { prerequisiteId: "asc" } } },
      }),
      db.query.skills.findMany({ where: { id: { in: [...after] } } }),
    ]);

    if (!row) {
      return;
    }

    const before = row.prerequisites.map((edge) => edge.prerequisiteId);
    const added = after.filter((skillId) => !before.includes(skillId));

    const [result] = (
      await db.execute<{ cycle: boolean }>(sql`
      WITH RECURSIVE reachable(id) AS (
        SELECT unnest(${sql.param(added)}::uuid[])
        UNION
        SELECT edge.prerequisite_id FROM skill_prerequisites edge
        JOIN reachable ON edge.skill_id = reachable.id
        WHERE edge.skill_id <> ${id}::uuid
      )
      SELECT EXISTS(SELECT 1 FROM reachable WHERE id = ${id}::uuid) AS cycle
    `)
    ).rows;

    const cycle = result?.cycle ?? false;

    return {
      before,
      problem:
        sharedProblem(row, skills, after) ??
        (cycle ? "A new prerequisite edge would create a cycle." : undefined),
      roots: { skillIds: [...new Set([id, ...before, ...after])] },
      unit: { id, kind: "skill" },
    };
  },
  model: "Skill",
  op: "setPrerequisites",
  rules: `setPrerequisites: [skillId, …], the skill's final prerequisites. ${rules} Only new edges that make a cycle are refused.`,
  schema: collectionIds.transform((ids) => ids.toSorted()),
  table: "skills",
  write: async (tx, id, value) => {
    const ids = collectionIds.parse(value);

    const previous = await tx.query.skillPrerequisites.findMany({ where: { skillId: id } });

    await writeSkillsPrerequisites(tx, {
      among: new Set([...ids, ...previous.map((edge) => edge.prerequisiteId)]),
      updates: [{ kept: ids, skillId: id }],
    });
  },
});

import { type TransactionClient, foundRow, matching, tables } from "@zoonk/db";
import {
  type TeachingCourse,
  coursesTeaching,
  listTeachingCourses,
} from "../../brands/openings/_utils/line-courses";
import { collectionHandler, collectionIds } from "./collection-handler";

function findLine(db: TransactionClient, id: string) {
  return db.query.openingLines.findFirst({
    where: { id, position: { isNotNull: true } },
    with: { opening: { columns: { id: true, organizationId: true } }, skills: true },
  });
}

function skillsOf(courses: readonly TeachingCourse[]): string[] {
  return [...new Set(courses.flatMap(({ skillIds }) => skillIds))];
}

/** Which courses on the company's page teach what a job asks for. */
export const openingLineCourses = collectionHandler({
  audience: "company",
  load: async (db, id, after) => {
    const line = await findLine(db, id);

    if (!line) {
      return;
    }

    const asked = collectionIds.parse(after);
    const courses = await listTeachingCourses(line.opening.organizationId, db);
    const missing = asked.find((courseId) => !courses.some((course) => course.id === courseId));

    const problems = [
      line.section !== "asks" &&
        line.section !== "plus" &&
        "Only a line of `asks` or `plus` is something a course teaches.",
      missing && `Course ${missing} isn't on your page, or none of its lessons is written yet.`,
      new Set(asked).size !== asked.length && "Each course appears once.",
    ];

    return {
      before: coursesTeaching({ courses, skillIds: line.skills.map(({ skillId }) => skillId) }).map(
        (course) => course.id,
      ),
      problem: problems.find((problem) => typeof problem === "string"),
      roots: {},
      unit: { id: line.opening.id, kind: "brandOpening" },
    };
  },
  model: "OpeningLine",
  op: "setCourses",
  rules:
    "Ids of the courses on your page that teach what a line of a job's `asks` or `plus` asks for, by the line's id. Someone who learned them has a check beside it. An empty list when none does.",
  schema: collectionIds,
  table: "opening_lines",
  write: async (tx, lineId, after) => {
    const { opening, skills } = foundRow(await findLine(tx, lineId));
    const courses = await listTeachingCourses(opening.organizationId, tx);
    const asked = collectionIds.parse(after);

    const had = coursesTeaching({ courses, skillIds: skills.map(({ skillId }) => skillId) });
    const kept = skillsOf(courses.filter(({ id }) => asked.includes(id)));

    const gone = skillsOf(had.filter(({ id }) => !asked.includes(id))).filter(
      (skillId) => !kept.includes(skillId),
    );

    const added = skillsOf(
      courses.filter(({ id }) => asked.includes(id) && !had.some((course) => course.id === id)),
    );

    await tx
      .delete(tables.openingLineSkills)
      .where(matching.openingLineSkills({ lineId, skillId: { in: gone } }));

    if (added.length > 0) {
      await tx
        .insert(tables.openingLineSkills)
        .values(added.map((skillId) => ({ lineId, skillId })))
        .onConflictDoNothing();
    }
  },
});

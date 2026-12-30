import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { z } from "zod";
import {
  type TeachingCourse,
  coursesTeaching,
  listTeachingCourses,
} from "../../brands/openings/_utils/line-courses";
import { type Resolution, refuse } from "../_utils/resolved-change";
import { collectionIds } from "./collection-handler";
import { defineFixHandler, fieldChangeSchema, idSchema } from "./fix-handler";

const MODEL = "OpeningLine";
const OP = "setCourses";

function findLine(db: TransactionClient, id: string) {
  return db.query.openingLines.findFirst({
    where: { id, position: { isNotNull: true } },
    with: { opening: { columns: { id: true, organizationId: true } }, skills: true },
  });
}

const skillsSchema = z.object({ added: collectionIds, removed: collectionIds });

const storedSchema = z.object({
  fields: z.array(fieldChangeSchema),
  id: idSchema,
  model: z.literal(MODEL),
  op: z.literal(OP),
  /**
   * What it ties the line to and unties it from. A course teaches more than the line was tied to, so
   * its undo turns these around and never works them out from the courses again.
   */
  skills: skillsSchema,
  undoes: z.boolean(),
});

type Stored = z.infer<typeof storedSchema>;

type Proposed = {
  courseIds: string[];
  id: string;
  /** Only an undo's, which says exactly what goes back. */
  skills?: Stored["skills"];
};

function skillsOf(courses: readonly TeachingCourse[]): string[] {
  return [...new Set(courses.flatMap(({ skillIds }) => skillIds))];
}

/** Every skill of a course the line gains, and those of one it loses that no course it keeps teaches. */
function compareCourses({
  asked,
  courses,
  had,
}: {
  asked: readonly string[];
  courses: readonly TeachingCourse[];
  had: readonly TeachingCourse[];
}): Stored["skills"] {
  const wanted = courses.filter(({ id }) => asked.includes(id));
  const kept = new Set(skillsOf(wanted));

  return {
    added: skillsOf(wanted.filter(({ id }) => !had.some((course) => course.id === id))),
    removed: skillsOf(had.filter(({ id }) => !asked.includes(id))).filter((id) => !kept.has(id)),
  };
}

async function resolve(
  db: TransactionClient,
  { courseIds, id, skills }: Proposed,
): Promise<Resolution<Stored>> {
  const line = await findLine(db, id);

  if (!line) {
    return refuse(`No ${MODEL} with id ${id}.`);
  }

  if (line.section !== "asks" && line.section !== "plus") {
    return refuse("Only a line of `asks` or `plus` is something a course teaches.");
  }

  const courses = await listTeachingCourses(line.opening.organizationId, db);
  const missing = courseIds.find((courseId) => !courses.some((course) => course.id === courseId));

  if (missing) {
    return refuse(`Course ${missing} isn't on your page, or none of its lessons is written yet.`);
  }

  if (new Set(courseIds).size !== courseIds.length) {
    return refuse("Each course appears once.");
  }

  const tied = line.skills.map(({ skillId }) => skillId);
  const had = coursesTeaching({ courses, skillIds: tied });
  const before = had.map((course) => course.id);

  if (isDeepStrictEqual(courseIds, before)) {
    return refuse("These courses are already stored.");
  }

  const changed = skills ?? compareCourses({ asked: courseIds, courses, had });

  return {
    effects: [],
    ok: true,
    stored: {
      fields: [{ after: courseIds, before, field: OP }],
      id,
      model: MODEL,
      op: OP,
      skills: {
        added: changed.added.filter((skillId) => !tied.includes(skillId)).toSorted(),
        removed: changed.removed.filter((skillId) => tied.includes(skillId)).toSorted(),
      },
      undoes: skills !== undefined,
    },
    unit: { id: line.opening.id, kind: "brandOpening" },
  };
}

/** Which courses on the company's page teach what a job asks for. */
export const openingLineCourses = defineFixHandler<typeof MODEL, Proposed, Stored>({
  apply: async (tx, { id: lineId, skills: { added, removed } }) => {
    await tx
      .delete(tables.openingLineSkills)
      .where(matching.openingLineSkills({ lineId, skillId: { in: removed } }));

    // One merged into another since is that one now.
    const skills = await tx.query.skills.findMany({
      columns: { id: true, mergedIntoId: true },
      where: { id: { in: added } },
    });

    if (skills.length > 0) {
      await tx
        .insert(tables.openingLineSkills)
        .values(skills.map(({ id, mergedIntoId }) => ({ lineId, skillId: mergedIntoId ?? id })))
        .onConflictDoNothing();
    }
  },
  audience: "company",
  model: MODEL,
  op: OP,
  proposal: {
    rules:
      "Ids of the courses on your page that teach what a line of a job's `asks` or `plus` asks for, by the line's id. Someone who learned them has a check beside it. An empty list when none does.",
    schema: z
      .strictObject({ id: idSchema, model: z.literal(MODEL), setCourses: collectionIds })
      .transform(({ id, setCourses }) => ({ courseIds: setCourses, id })),
  },
  resolve,
  revert: (db, { fields, id, skills: { added, removed } }) =>
    resolve(db, {
      courseIds: collectionIds.parse(fields[0]?.before),
      id,
      skills: { added: removed, removed: added },
    }),
  stored: storedSchema,
  table: "opening_lines",
  targets: ({ id }) => [{ id, model: MODEL, part: OP }],
  toProposed: ({ fields, id, skills, undoes }) => ({
    courseIds: collectionIds.parse(fields[0]?.after),
    id,
    ...(undoes && { skills }),
  }),
});

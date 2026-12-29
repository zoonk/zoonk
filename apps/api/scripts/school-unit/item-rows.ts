import { type WritingKey, claimWriting } from "@zoonk/core/library/official-units/claim-writing";
import { loadLessonProofs } from "@zoonk/core/library/official-units/lesson-proofs";
import {
  type PlannedUnit,
  type SchoolUnitInput,
  type TeachingPlan,
  type UnitLesson,
} from "@zoonk/core/library/official-units/school-unit-contract";
import { findMissingItems } from "@zoonk/core/library/official-units/unit-parts";
import { db, tables } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { z } from "zod";
import { readSharedLibrary } from "../../../../packages/core/src/schools/access/shared-library";
import { loadCurriculum } from "../../../../packages/core/src/schools/curricula/load-curriculum";

const CURRICULUM = "school-unit";

/** The unit, with the keys a class of it would have in its place's file. */
export type ItemInput = SchoolUnitInput & { gradeKey: string; subjectKey: string };

export type LibraryIcon = Pick<
  typeof tables.lessonIcons.$inferInsert,
  "name" | "smallUrl" | "styleVersion" | "tags" | "url"
>;

/** What production's library has before any school asks: its owner, and the pictures lessons name. */
export async function setUpLibrary(icons: readonly LibraryIcon[]): Promise<void> {
  await db
    .insert(tables.organizations)
    .values({ name: "Library", slug: AI_ORG_SLUG })
    .onConflictDoNothing();

  if (icons.length > 0) {
    await db
      .insert(tables.lessonIcons)
      .values(
        icons.map((icon) => ({
          ...icon,
          description: icon.name,
          generatedAt: new Date(),
          runId: CURRICULUM,
          status: "completed" as const,
        })),
      );
  }
}

/** Loads the unit's items as a curriculum of their own and claims them, as a school's ask would. */
export async function setUpItems(input: ItemInput): Promise<WritingKey[]> {
  const { country, gradeKey, items, language, minutes, stage, subjectKey } = input;

  await loadCurriculum({
    framework: {
      credit: null,
      id: CURRICULUM,
      language,
      license: null,
      name: CURRICULUM,
      place: country,
      publisher: CURRICULUM,
      source: null,
      textUse: "show",
      validFrom: null,
      validTo: null,
      version: "1",
    },
    items: items.map(({ code, text }, order) => ({
      code,
      grades: [gradeKey],
      id: code,
      kind: "item",
      order,
      otherCodes: [],
      parent: null,
      replacedBy: null,
      shortTitle: null,
      subjects: [subjectKey],
      teachable: true,
      text,
    })),
  });

  const rows = await readSharedLibrary((client) =>
    client.query.curriculumItems.findMany({
      columns: { id: true },
      where: { framework: { publisherId: CURRICULUM } },
    }),
  );

  const claim = await claimWriting({
    canWait: false,
    items: rows.map(({ id: itemId }) => ({
      gradeKey,
      itemId,
      language,
      minutes,
      pieces: ["classPlan", "lessons"],
      stage,
      subjectKey,
    })),
    payment: { limits: [], organizationId: null, payer: "zoonk", subscriptionId: null },
  });

  return claim.status === "claimed" ? claim.runs : [];
}

const savedSchema = z.object({
  placed: z.object({ courseId: z.string(), lessons: z.array(z.custom<UnitLesson>()) }),
  skills: z.object({ itemSkills: z.array(z.unknown()) }),
  unit: z.custom<PlannedUnit>(),
});

/** What the runs stored, in one piece a person can read. */
export async function readWritten(keys: readonly WritingKey[]) {
  const itemIds = keys.map(({ itemId }) => itemId);

  const rows = await db.query.contentWritings.findMany({
    where: { itemId: { in: [...itemIds] }, piece: "lessons" },
  });

  const [first] = rows.map(({ saved }) => savedSchema.parse(saved));

  if (!first) {
    throw new Error("Nothing was written");
  }

  const stored = await readSharedLibrary((client) =>
    client.query.teachingPlans.findMany({ where: { itemIds: { arrayOverlaps: [...itemIds] } } }),
  );

  const { placed, skills, unit } = first;

  const codes = unit.items.map(({ code }) => code);

  const plans = stored.map(({ checks, content, language, stage }) =>
    z
      .custom<TeachingPlan>()
      .parse({
        codes,
        language,
        stage,
        ...z.looseObject({}).parse(checks),
        ...z.looseObject({}).parse(content),
      }),
  );

  const lessons = await Promise.all(
    placed.lessons.map(async (lesson) => {
      const proofs = await loadLessonProofs(lesson.lessonId);
      return { ...lesson, proofs, status: proofs.length > 0 ? "ready" : "stopped" };
    }),
  );

  return {
    courseId: placed.courseId,
    itemSkills: skills.itemSkills,
    lessons,
    missing: findMissingItems({
      items: unit.items,
      lessonProofs: lessons.flatMap(({ proofs }) => proofs),
      plans,
    }),
    plans,
    unit,
  };
}

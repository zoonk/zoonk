import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type TeachingPlan } from "../../library/official-units/school-unit-contract";
import { changeSharedLibrary, readSharedLibrary } from "../access/shared-library";
import { storeSchoolUnit } from "../library/store-unit";
import { toJson } from "../work/to-json";
import { seededId } from "./seeded-ids";

const FOLDER = resolve(import.meta.dirname, "../../../fixtures/school-units");

const proofsSchema = z.array(
  z.object({
    asks: z.string(),
    code: z.string(),
    isTaught: z.boolean(),
    lessonId: z.null(),
    model: z.string(),
  }),
);

const iconSchema = z.object({ name: z.string(), smallUrl: z.string().nullable(), url: z.string() });

/** A lesson's drawing, with the library's pictures on it by the names its program calls them. */
const drawingSchema = z.object({
  book: z.record(z.string(), z.unknown()),
  icons: z.record(z.string(), iconSchema),
  id: z.string(),
  model: z.string(),
  parts: z.looseObject({}),
  program: z.string(),
  promptVersion: z.string(),
  words: z.looseObject({}),
});

/** Its icons by name, since the library keeps each under an id of its own. */
const summarySchema = z.looseObject({
  ideas: z.array(z.looseObject({ iconId: z.string().optional() })),
});

const stepSchema = z.object({
  content: z.record(z.string(), z.unknown()),
  contractVersion: z.int(),
  kind: z.enum(["activity", "check", "explanation", "hook", "worked_example"]),
  marks: z.record(z.string(), z.unknown()).nullable(),
});

const lessonSchema = z.object({
  canDo: z.string(),
  description: z.string(),
  drawing: drawingSchema.nullish(),
  minutes: z.int(),
  proofs: proofsSchema,
  skills: z.array(z.int()),
  status: z.enum(["ready", "stopped"]),
  steps: z.array(stepSchema),
  summary: summarySchema.nullish(),
  title: z.string(),
});

/** What the writer made once, kept as it came out. */
const unitSchema = z.object({
  itemSkills: z.array(z.object({ code: z.string(), skills: z.array(z.int()) })),
  lessons: z.array(lessonSchema),
  plans: z.array(z.custom<TeachingPlan>((value) => typeof value === "object")),
  skills: z.array(z.string()),
  unit: z.object({
    description: z.string(),
    model: z.string(),
    promptVersion: z.string(),
    runId: z.string(),
    title: z.string(),
  }),
});

export type SeedUnit = z.output<typeof unitSchema>;

type SeededUnit = {
  /** The course its lessons go in. */
  course: { language: string; title: string };
  curriculum: string;
  file: string;
  gradeKey: string;
  subjectKey: string;
};

const toId = (...parts: string[]) => seededId("school-unit", ...parts);

const toSlug = (words: string) => normalizeString(words).replaceAll(/[^a-z0-9]+/gu, "-");

/** The library's own pictures, which production drew once. Returns their ids by name. */
async function seedIcons({ lessons }: SeedUnit): Promise<ReadonlyMap<string, string>> {
  const icons = new Map(
    lessons
      .flatMap(({ drawing }) => Object.values(drawing?.icons ?? {}))
      .map((icon) => [icon.name, icon]),
  );

  if (icons.size === 0) {
    return new Map();
  }

  await db
    .insert(tables.lessonIcons)
    .values(
      [...icons.values()].map((icon) => ({
        ...icon,
        description: icon.name,
        generatedAt: new Date(),
        runId: "seed",
        status: "completed" as const,
        styleVersion: 1,
      })),
    )
    .onConflictDoNothing();

  const rows = await db.query.lessonIcons.findMany({
    columns: { id: true, name: true },
    where: { name: { in: [...icons.keys()] } },
  });

  return new Map(rows.map(({ id, name }) => [name, id]));
}

function withIcons(summary: z.output<typeof summarySchema>, iconIds: ReadonlyMap<string, string>) {
  return toJson({
    ...summary,
    ideas: summary.ideas.map(({ iconId, ...idea }) => ({
      ...idea,
      ...(iconId && { iconId: iconIds.get(iconId) }),
    })),
  });
}

function toDrawingRow({
  drawing: { book, icons, parts, words, ...drawing },
  iconIds,
  lessonId,
  provenance: { generatedAt, runId },
}: {
  drawing: NonNullable<SeedUnit["lessons"][number]["drawing"]>;
  iconIds: ReadonlyMap<string, string>;
  lessonId: string;
  provenance: { generatedAt: Date; runId: string };
}) {
  const used = Object.entries(icons).flatMap(([called, { name }]): [string, string][] => {
    const id = iconIds.get(name);
    return id ? [[called, id]] : [];
  });

  return {
    ...drawing,
    book: toJson(book),
    generatedAt,
    icons: toJson(Object.fromEntries(used)),
    lessonId,
    parts: toJson(parts),
    runId,
    words: toJson(words),
  };
}

/** What each lesson of the unit shows: its drawing, its screens and its summary. */
async function writeScreens({
  lessonId,
  stepId,
  unit,
}: {
  lessonId: (index: number) => string;
  stepId: (lesson: number, position: number) => string;
  unit: SeedUnit;
}) {
  const { model, promptVersion, runId } = unit.unit;
  const provenance = { generatedAt: new Date(), model, promptVersion, runId };
  const iconIds = await seedIcons(unit);

  const drawings = unit.lessons.flatMap(({ drawing }, index) =>
    drawing ? [toDrawingRow({ drawing, iconIds, lessonId: lessonId(index), provenance })] : [],
  );

  if (drawings.length > 0) {
    await db.insert(tables.lessonDrawings).values(drawings).onConflictDoNothing();
  }

  await db
    .insert(tables.steps)
    .values(
      unit.lessons.flatMap(({ steps }, index) =>
        steps.map(({ content, contractVersion, kind, marks }, position) => ({
          ...provenance,
          content: toJson(content),
          contractVersion,
          id: stepId(index, position),
          kind: kind === "worked_example" ? ("workedExample" as const) : kind,
          lessonId: lessonId(index),
          position,
          ...(marks && { marks: toJson(marks) }),
        })),
      ),
    )
    .onConflictDoNothing();

  await Promise.all(
    unit.lessons.map(({ summary }, index) =>
      db
        .update(tables.lessons)
        .set({
          contentStatus: "completed",
          specStatus: "completed",
          ...(summary && { summary: withIcons(summary, iconIds) }),
        })
        .where(eq(tables.lessons.id, lessonId(index))),
    ),
  );
}

export async function writeSeedLessons({
  course,
  file,
  stage = "youngTeens",
  unit,
}: {
  course: SeededUnit["course"];
  file: string;
  stage?: ContentStage;
  unit: SeedUnit;
}) {
  const { language, title } = course;
  const { model, promptVersion, runId } = unit.unit;
  const provenance = { generatedAt: new Date(), model, promptVersion, runId };
  const courseId = toId("course", title);
  const chapterId = toId("chapter", file);
  const skillId = (index: number) => toId("skill", unit.skills[index] ?? "");
  const lessonId = (index: number) => toId("lesson", file, String(index));

  const { id: organizationId } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }),
  );

  await db
    .insert(tables.courses)
    .values({
      ...provenance,
      id: courseId,
      isPublished: false,
      language,
      normalizedTitle: normalizeString(title),
      organizationId,
      slug: toSlug(title),
      stage,
      title,
    })
    .onConflictDoNothing();

  await db
    .insert(tables.skills)
    .values(
      unit.skills.map((name, index) => ({
        ...provenance,
        description: name,
        id: skillId(index),
        identityKey: skillId(index),
        language,
        level: "beginner" as const,
        name,
        normalizedName: normalizeString(name),
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.chapters)
    .values({
      ...provenance,
      description: unit.unit.description,
      homeCourseId: courseId,
      id: chapterId,
      identityKey: chapterId,
      language,
      level: "beginner",
      normalizedTitle: normalizeString(unit.unit.title),
      outlineStatus: "completed",
      slug: toSlug(unit.unit.title),
      title: unit.unit.title,
    })
    .onConflictDoNothing();

  await db
    .insert(tables.courseChapters)
    .values({
      chapterId,
      courseId,
      level: "beginner",
      position: await db.$count(
        tables.courseChapters,
        matching.courseChapters({ chapterId: { ne: chapterId }, courseId }),
      ),
    })
    .onConflictDoNothing();

  await db
    .insert(tables.lessons)
    .values(
      unit.lessons.map((lesson, index) => ({
        ...provenance,
        canDo: lesson.canDo,
        contentStatus: "completed" as const,
        description: lesson.description,
        estimatedMinutes: lesson.minutes,
        homeChapterId: chapterId,
        id: lessonId(index),
        identityKey: lessonId(index),
        language,
        level: "beginner" as const,
        normalizedTitle: normalizeString(lesson.title),
        slug: toSlug(lesson.title),
        specStatus: "completed" as const,
        stage,
        title: lesson.title,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.chapterLessons)
    .values(
      unit.lessons.map((_, position) => ({ chapterId, lessonId: lessonId(position), position })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.lessonSkills)
    .values(
      unit.lessons.flatMap(({ skills }, index) =>
        skills.map((skill) => ({ lessonId: lessonId(index), skillId: skillId(skill) })),
      ),
    )
    .onConflictDoNothing();

  const stepId = (lesson: number, position: number) =>
    toId("step", file, String(lesson), String(position));

  await writeScreens({ lessonId, stepId, unit });

  return { courseId, lessonId, skillId, stepId };
}

async function readUnit(file: string): Promise<SeedUnit> {
  return unitSchema.parse(JSON.parse(await readFile(resolve(FOLDER, `${file}.json`), "utf8")));
}

/** Says which curriculum's grade and subject a course is, as one the writer makes has from the start. */
export async function placeCourse({
  courseId,
  curriculum,
  ...place
}: {
  courseId: string;
  curriculum: string;
  gradeKey: string;
  subjectKey: string;
}): Promise<void> {
  const { id: curriculumId } = await readSharedLibrary((client) =>
    client.query.curriculumFrameworks
      .findFirst({ columns: { id: true }, where: { publisherId: curriculum } })
      .then(foundRow),
  );

  await db
    .update(tables.courses)
    .set({ ...place, curriculumId })
    .where(eq(tables.courses.id, courseId));
}

async function seedUnit({
  course,
  curriculum,
  file,
  gradeKey,
  subjectKey,
}: SeededUnit): Promise<void> {
  const unit = await readUnit(file);
  const { courseId, lessonId, skillId } = await writeSeedLessons({ course, file, unit });
  const place = { curriculum, gradeKey, subjectKey };
  await placeCourse({ ...place, courseId });

  await storeSchoolUnit({
    itemSkills: unit.itemSkills.map(({ code, skills }) => ({
      code,
      skillIds: skills.map((skill) => skillId(skill)),
    })),
    items: place,
    lessons: unit.lessons.map(({ proofs, status }, index) => ({
      lessonId: lessonId(index),
      proofs: proofs.map((proof) => ({ ...proof, lessonId: lessonId(index) })),
      status,
    })),
    plans: unit.plans,
    unit: unit.unit,
  });
}

/** Our own names for items whose publisher has none. */
const RATIOS: Record<string, string> = {
  "6.RP.A.1": "What a ratio says",
  "6.RP.A.2": "What one costs",
  "6.RP.A.3.a": "Tables of equal ratios",
  "6.RP.A.3.b": "Prices and speeds",
  "6.RP.A.3.c": "Percent of a number",
  "6.RP.A.3.d": "Change one unit into another",
};

async function nameRatios(): Promise<string> {
  return changeSharedLibrary(async (client) => {
    const items = await client.query.curriculumItems.findMany({
      where: { code: { in: Object.keys(RATIOS) }, framework: { place: "US" } },
      with: { framework: { columns: { publisherId: true } } },
    });

    for (const { code, id, shortTitle } of items) {
      if (shortTitle === null) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await client
          .update(tables.curriculumItems)
          .set({ shortTitle: RATIOS[code ?? ""] })
          .where(eq(tables.curriculumItems.id, id));
      }
    }

    return items[0]?.framework.publisherId ?? "";
  });
}

const RATIO_TABLES = "6.RP.A.3.a";

const RATIOS_FILE = "6rpa3a";

/** What the first lesson of our own sample class shows. Its course says the rest. */
export async function writeRatioScreens(lessonId: string): Promise<void> {
  await writeScreens({
    lessonId: () => lessonId,
    stepId: (lesson, position) => toId("step", RATIOS_FILE, String(lesson), String(position)),
    unit: await readUnit(RATIOS_FILE),
  });
}

/** A class in English for the course our own sample class already follows, and its first lesson. */
async function seedRatios({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { lessons, plans, unit } = await readUnit(RATIOS_FILE);
  const skills = await db.query.lessonSkills.findMany({ where: { lessonId } });

  const proofs = lessons.flatMap((lesson) =>
    lesson.proofs.map((proof) => ({ ...proof, lessonId })),
  );

  const place = { curriculum: await nameRatios(), gradeKey: "6", subjectKey: "math" };
  await placeCourse({ ...place, courseId });

  await storeSchoolUnit({
    itemSkills: [{ code: RATIO_TABLES, skillIds: skills.map(({ skillId }) => skillId) }],
    items: place,
    lessons: [{ lessonId, proofs, status: "ready" }],
    plans,
    unit,
  });
}

/** What each lesson of Brazil's two units shows, in order. */
const PICTURES = { ef06ma22: ["ruler", "set square"], ef06ma33: ["notepad", "bar chart"] };

/** Two units the writer made for Brazil's grade 6 math, and one class in English. */
export async function seedUnits(ratios: {
  courseId: string;
  lessonId: string;
}): Promise<{ lessonId: string; picture: string }[]> {
  const brazil = {
    course: { language: "pt", title: "Matemática, 6º ano" },
    curriculum: "bncc-2018",
    gradeKey: "6",
    subjectKey: "math",
  };

  // Both go in one course, so they take turns.
  await seedUnit({ ...brazil, file: "ef06ma22" });
  await seedUnit({ ...brazil, file: "ef06ma33" });
  await seedRatios(ratios);

  return Object.entries(PICTURES).flatMap(([file, pictures]) =>
    pictures.map((picture, index) => ({ lessonId: toId("lesson", file, String(index)), picture })),
  );
}

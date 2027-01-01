import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { db, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { toJson } from "../work/to-json";
import { toExamSkillId } from "./exam-questions";
import { seededId } from "./seeded-ids";

const FILE = resolve(import.meta.dirname, "../../../fixtures/school-units/paths-9-math.json");
const HAND_WRITTEN = { model: "zoonk/hand-written", promptVersion: "seed-v2", runId: "seed-v2" };

const questionSchema = z.strictObject({
  code: z.string(),
  question: z.string(),
  reason: z.string(),
  right: z.string(),
  wrong: z.array(z.string()).length(3),
});

const lessonSchema = z.strictObject({
  canDo: z.string(),
  code: z.string(),
  description: z.string(),
  minutes: z.int(),
  picture: z.string(),
  steps: z.array(
    z.strictObject({
      content: z.record(z.string(), z.unknown()),
      kind: z.enum(["check", "explanation"]),
    }),
  ),
  title: z.string(),
});

const fileSchema = z.strictObject({
  lessons: z.array(lessonSchema),
  questions: z.array(questionSchema),
});

const toId = (...parts: string[]) => seededId("path-library", ...parts);
const toLessonId = (code: string) => toId("lesson", code);

/** The one skill that stays with a single question and no lesson, so a path to it has something to make. */
export const UNWRITTEN = "EF07MA17";
/** What the discounts are built on. */
export const FRACTIONS = "EF06MA07";
export const DISCOUNTS = "EF07MA02";
export const WHOLE_NUMBERS = "EF07MA03";

type Written = z.output<typeof fileSchema>;

export type SeedQuestion = Written["questions"][number] & {
  content: object;
  /** Null for the ones only a teacher asked. */
  itemId: string | null;
  skillId: string;
};

function toContent(
  { question, reason, right, wrong }: Written["questions"][number],
  index: number,
) {
  return {
    context: null,
    fixedOrder: false,
    image: null,
    // The right one isn't always the first.
    options: wrong
      .toSpliced(index % (wrong.length + 1), 0, right)
      .map((text) => ({ isCorrect: text === right, misconception: null, reason, text })),
    question,
    select: 1,
    visual: null,
  };
}

async function writeLessons(lessons: Written["lessons"]): Promise<void> {
  const provenance = { ...HAND_WRITTEN, generatedAt: new Date() };

  await db
    .insert(tables.lessons)
    .values(
      lessons.map(({ canDo, code, description, minutes, title }) => ({
        ...provenance,
        canDo,
        contentStatus: "completed" as const,
        description,
        estimatedMinutes: minutes,
        id: toLessonId(code),
        identityKey: toLessonId(code),
        language: "pt",
        level: "beginner" as const,
        normalizedTitle: normalizeString(title),
        slug: toLessonId(code),
        specStatus: "completed" as const,
        stage: "youngTeens" as const,
        title,
      })),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.steps)
    .values(
      lessons.flatMap(({ code, steps }) =>
        steps.map(({ content, kind }, position) => ({
          ...provenance,
          content: toJson(content),
          id: toId("step", code, String(position)),
          kind,
          lessonId: toLessonId(code),
          position,
          skillId: toExamSkillId(code),
        })),
      ),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.lessonSkills)
    .values(
      lessons.map(({ code }) => ({ lessonId: toLessonId(code), skillId: toExamSkillId(code) })),
    )
    .onConflictDoNothing();
}

/**
 * Enough of the library for a class to have paths from: questions on three skills, a lesson on two of them and what one
 * is built on. They're the exam's own skills, so its answers count too.
 */
export async function writePathLibrary(): Promise<{
  lessons: { code: string; lessonId: string; picture: string }[];
  /** What each skill is called, by its code. */
  names: ReadonlyMap<string, string>;
  questions: SeedQuestion[];
}> {
  const { lessons, questions: written } = fileSchema.parse(
    JSON.parse(await readFile(FILE, "utf8")),
  );

  const questions = written.map((one, index) => ({
    ...one,
    content: toContent(one, index),
    itemId: one.code === UNWRITTEN ? null : toId("item", one.question),
    skillId: toExamSkillId(one.code),
  }));

  await db
    .insert(tables.items)
    .values(
      questions.flatMap(({ content, itemId, skillId }, index) =>
        itemId
          ? [
              {
                ...HAND_WRITTEN,
                content: toJson(content),
                difficulty: (index % 3) - 1,
                format: "multipleChoice" as const,
                generatedAt: new Date(),
                id: itemId,
                language: "pt",
                skillId,
                stage: "youngTeens" as const,
              },
            ]
          : [],
      ),
    )
    .onConflictDoNothing();

  await db
    .insert(tables.skillPrerequisites)
    .values({ prerequisiteId: toExamSkillId(FRACTIONS), skillId: toExamSkillId(DISCOUNTS) })
    .onConflictDoNothing();

  await writeLessons(lessons);

  const skills = await db.query.skills.findMany({
    columns: { id: true, name: true },
    where: { id: { in: questions.map(({ skillId }) => skillId) } },
  });

  return {
    lessons: lessons.map(({ code, picture }) => ({ code, lessonId: toLessonId(code), picture })),
    names: new Map(
      questions.map(({ code, skillId }) => [
        code,
        skills.find(({ id }) => id === skillId)?.name ?? "",
      ]),
    ),
    questions,
  };
}

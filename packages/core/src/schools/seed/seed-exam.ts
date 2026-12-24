import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { changeSharedLibrary } from "../access/shared-library";
import { workInSchool } from "../access/work-in-school";
import { SAEB } from "../curricula/sources/saeb";
import { type TestRules } from "../tests/test-rules";
import { FIRST_VERSION } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import { answerPractice } from "./seed-class-work";
import {
  type SeededName,
  seededClassId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const FILE = resolve(import.meta.dirname, "../../../fixtures/school-units/saeb-9-math.json");
const CURRICULUM = "bncc-2018";
const HAND_WRITTEN = { model: "zoonk/hand-written", promptVersion: "seed-v2", runId: "seed-v2" };

/** Questions with four choices for the last year of middle school, each on one official code. */
const questionsSchema = z.array(
  z.strictObject({
    code: z.string(),
    question: z.string(),
    reason: z.string(),
    right: z.string(),
    skill: z.string(),
    wrong: z.array(z.string()).length(3),
  }),
);

const toId = (...parts: string[]) => seededId("exam-questions", ...parts);

export async function writeExamQuestions(): Promise<string[]> {
  const rows = questionsSchema.parse(JSON.parse(await readFile(FILE, "utf8")));

  const provenance = { ...HAND_WRITTEN, generatedAt: new Date() };

  await prisma.skill.createMany({
    data: rows.map(({ code, skill }) => ({
      ...provenance,
      description: skill,
      id: toId("skill", code),
      identityKey: toId("skill", code),
      language: "pt",
      level: "beginner" as const,
      name: skill,
      normalizedName: normalizeString(skill),
    })),
    skipDuplicates: true,
  });

  await prisma.item.createMany({
    data: rows.map(({ code, question, reason, right, wrong }, index) => ({
      ...provenance,
      content: {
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
      },
      difficulty: (index % 3) - 1,
      format: "multipleChoice" as const,
      id: toId("item", code),
      language: "pt",
      skillId: toId("skill", code),
      stage: "youngTeens" as const,
    })),
    skipDuplicates: true,
  });

  await changeSharedLibrary(async (db) => {
    const items = await db.curriculumItem.findMany({
      select: { code: true, id: true },
      where: { code: { in: rows.map(({ code }) => code) }, framework: { publisherId: CURRICULUM } },
    });

    await db.curriculumItemSkill.createMany({
      data: items.map(({ code, id }) => ({
        itemId: id,
        linkedBy: "seed",
        share: 1,
        skillId: toId("skill", code ?? ""),
      })),
      skipDuplicates: true,
    });
  });

  return rows.map(({ code }) => toId("item", code));
}

const DAYS_AGO = 9;
const MOST = 26;
const MINUTES = 50;
/** Every student misses some, and some questions are missed by more of them. */
const SPREAD = 11;
const STEP_BY_STUDENT = 7;
const STEP_BY_QUESTION = 4;
const MISSED = 3;

/** A test shaped like the exam this class sits this year, taken and read last week. */
export async function seedExam({
  className,
  school: { classes, key },
  teacher,
}: {
  className: string;
  school: SeededSchool;
  teacher: SeededName;
}): Promise<void> {
  const copied = await copyBankQuestions(await writeExamQuestions());
  const questions = copied.map(({ question }) => question).slice(0, MOST);
  const assignmentId = seededId(key, "assignment", className, "exam");
  const classId = seededClassId(key, className);
  const teacherId = seededPersonId(key, teacher);
  const takenAt = new Date(Date.now() - DAYS_AGO * MS_PER_DAY);

  await workInSchool(seededId(key, "school"), async ({ db, school }) => {
    await db.assignment.createMany({
      data: {
        classId,
        classSubjectId: seededSubjectId(key, { name: className, subject: "math" }),
        content: toJson({
          questions,
          versions: {
            [FIRST_VERSION]: makeVersion({ assignmentId, letter: FIRST_VERSION, questions }),
          },
        }),
        createdAt: takenAt,
        dueAt: takenAt,
        givenById: teacherId,
        id: assignmentId,
        kind: "test",
        rules: toJson({
          exam: { examBlueprintId: null, framework: SAEB, name: "Saeb", questions: MOST },
          minutes: MINUTES,
        } satisfies Partial<TestRules>),
        title: "Saeb",
      },
      skipDuplicates: true,
    });

    await answerPractice({
      assignmentId,
      classId,
      db,
      isRight: ({ question, student }) =>
        (student * STEP_BY_STUDENT + question * STEP_BY_QUESTION) % SPREAD >=
        MISSED + (question % 4),
      key,
      students: classes.find(({ name }) => name === className)?.students ?? [],
      teacherId,
      timeZone: school.timeZone,
    });
  });
}

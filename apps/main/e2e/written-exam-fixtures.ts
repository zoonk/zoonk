import { randomUUID } from "node:crypto";
import { type Page, expect } from "@playwright/test";
import {
  type SavedWritingResult,
  writtenAnswerSchema,
} from "@zoonk/core/exams/essays/writing-contract";
import { deliverWritingGrade } from "@zoonk/core/exams/essays/writing-guide";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { getBaseURL } from "@zoonk/e2e/fixtures/base-url";
import { createE2EUser } from "@zoonk/e2e/fixtures/users";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { CRITERIA, GRADING, getWrittenExamStructure, task } from "./written-exam-blueprint";

const SHORT_TITLE = "Internal and external control";
const SHORT_OTHER_TITLE = "Accountability of public agents";

/** The bank holds two 30-line prompts, and a start may admit either. */
export const SHORT_TITLES = new RegExp(`^(${SHORT_TITLE}|${SHORT_OTHER_TITLE})$`, "u");
/** In an exam's last days, a goal that practises written answers on "final weeks" brings one each week. */
const DAYS_TO_EXAM = 2;

const SUPPORT_SENTENCES = 20;

/** As long as a board's own support text, which alone fills a laptop's screen. */
const SUPPORT_TEXT =
  "The Constitution gives Congress, with the Court of Accounts, the external control. ".repeat(
    SUPPORT_SENTENCES,
  );

function promptContent({
  key,
  skillId,
  title,
}: {
  key: "long" | "short";
  skillId: string;
  title: string;
}) {
  const { lines, points } = task(key);

  return {
    context: SUPPORT_TEXT.trim(),
    keyPoints: ["Name both controls"],
    question: "Write about the control of public administration.",
    rubric: CRITERIA.map(({ text }) => ({ criterion: text, description: text, points: null })),
    sampleOutline: "One paragraph per aspect.",
    writing: {
      aspects: CRITERIA.map(({ id, points: value, text }) => ({
        criterionId: id,
        description: text,
        points: value,
      })),
      assessedSkillIds: [skillId],
      criteria: CRITERIA.map(({ id, points: value, text }) => ({ id, name: text, points: value })),
      grading: GRADING,
      keySource: "practiceKey",
      lines,
      minimumWords: 5,
      part: "Written test",
      partMinimum: { max: 100, minimum: { unit: "points", value: 50 } },
      points,
      taskKey: key,
      title,
    },
  };
}

function addWrittenExamPrompts({ blueprintId, skillId }: { blueprintId: string; skillId: string }) {
  return Promise.all(
    [
      { key: "short" as const, title: SHORT_TITLE },
      { key: "short" as const, title: SHORT_OTHER_TITLE },
      { key: "long" as const, title: "Risk-based audit planning" },
    ].map(({ key, title }) =>
      itemFixture({
        content: promptContent({ key, skillId, title }),
        examBlueprintId: blueprintId,
        format: "essay",
        skillId,
      }),
    ),
  );
}

/**
 * A CGU-like exam learner whose next stop is a written question, after a finished first set, with the
 * question's prompt in the bank and, with `prompts: false`, none, so its start has to write one.
 */
export async function createWrittenExamGoal({
  plus = false,
  prompts = true,
  specialty = false,
}: { plus?: boolean; prompts?: boolean; specialty?: boolean } = {}) {
  const [user, skill, blueprint] = await Promise.all([
    createE2EUser(getBaseURL()),
    skillFixture({ name: `Write answers about public control ${randomUUID()}` }),
    examBlueprintFixture({
      identityKey: `cgu-${randomUUID()}`,
      name: "CGU",
      structure: getWrittenExamStructure({ specialty }),
    }),
  ]);

  const goal = await goalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    targetDate: new Date(toUTCMidnight(new Date()).getTime() + DAYS_TO_EXAM * MS_PER_DAY),
    timezone: "UTC",
    title: "Pass the CGU exam",
    userId: user.id,
  });

  const graph = {
    skills: [
      {
        area: "Written test",
        lessons: 2,
        name: skill.name,
        round: 0,
        skillId: skill.id,
        weight: null,
      },
    ],
  };

  const items = prompts
    ? await addWrittenExamPrompts({ blueprintId: blueprint.id, skillId: skill.id })
    : [];

  const [plan] = await Promise.all([
    planFixture({
      goalId: goal.id,
      graph,
      settings: { writtenCadence: "finalWeeks", writtenSkillIds: [skill.id] },
    }),
    learningProfileFixture({ activeGoalId: goal.id, buddyKind: "zu", userId: user.id }),
    plus &&
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" })
        .returning()
        .then(foundRow),
  ]);

  const { lesson } = await playableLessonFixture({ steps: ["check"] });

  const firstLessonKey = `skill:${skill.id}#0`;

  // One block finished and one left, so the written question comes between the two.
  await Promise.all([
    planItemFixture({ planId: plan.id, position: 0, skillId: skill.id, status: "done" }),
    planItemFixture({
      facts: { firstLessonKey },
      kind: "practice",
      planId: plan.id,
      position: 1,
      status: "done",
      titleSnapshot: "",
    }),
    planItemFixture({ lessonId: lesson.id, planId: plan.id, position: 2, skillId: skill.id }),
    planItemFixture({ kind: "boss", planId: plan.id, position: 3, titleSnapshot: "" }),
  ]);

  return { blueprintId: blueprint.id, goalId: goal.id, items, skillId: skill.id, user };
}

/** Today's Start opens the written question, which the tap admits. */
export async function startWrittenQuestion(page: Page) {
  await page.goto("/today");
  await page.getByRole("main").getByRole("button", { exact: true, name: "Start" }).click();
  await expect(page).toHaveURL(/\/essay\/[\w-]+/u);

  const blockId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));

  return { blockId, sessionId: block.sessionId };
}

const GRADED_TEXT =
  "The Constitution of 1988 establish two kinds of control. Internal control is done by each branch.";

const ERROR_QUOTE = "The Constitution of 1988 establish two kinds of control.";

/** A 30-line answer graded with points, with one language error. */
export const POINTS_GRADE = {
  content: { high: 19, low: 17 },
  criteria: CRITERIA.map(({ id, text }) => ({
    comment: `Comment on ${text}.`,
    id,
    level: "partial",
    name: text,
    quote: null,
  })),
  decimals: 0,
  deduction: { high: 0.4, low: 0.3 },
  errors: [
    {
      correction: "The Constitution of 1988 establishes two kinds of control.",
      kind: "grammar",
      quote: ERROR_QUOTE,
      start: 0,
    },
  ],
  ignoredFrom: null,
  kind: "points",
  max: 30,
  nextStep: {
    criterionId: "a2",
    example: null,
    quote: null,
    text: "Name two powers of the Court.",
  },
  rows: CRITERIA.map(({ id, points }) => ({ earned: points / 2, id, max: points })),
  total: { high: 18.7, low: 16.6 },
  zeroReason: null,
} satisfies SavedWritingResult;

/** The question's first answer, graded with points, admitted and saved as the grader would. */
export async function addGradedAnswer({
  admissionId: existingAdmissionId,
  blockId,
  grade = POINTS_GRADE,
  itemId,
  sessionId,
  text = GRADED_TEXT,
  userId,
}: {
  admissionId?: string;
  blockId: string;
  grade?: SavedWritingResult;
  itemId: string;
  sessionId: string;
  text?: string;
  userId: string;
}) {
  const admissionId = existingAdmissionId ?? randomUUID();
  const today = toUTCMidnight(new Date());
  const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));

  const payload = {
    ...(isJsonObject(block.payload) ? block.payload : {}),
    itemIds: [itemId],
    writing: { admissionId, draft: null, taskKey: "short" },
  };

  await Promise.all([
    db
      .update(tables.studySessionBlocks)
      .set({ payload, startedAt: new Date(), status: "active" })
      .where(eq(tables.studySessionBlocks.id, blockId)),
    !existingAdmissionId &&
      db
        .insert(tables.writingAdmissions)
        .values({ extra: false, id: admissionId, itemIds: [itemId], localDate: today, userId })
        .returning()
        .then(foundRow),
  ]);

  const item = foundRow(await db.query.items.findFirst({ where: { id: itemId } }));

  const attempt = foundRow(
    await db
      .insert(tables.attempts)
      .values({
        answer: {
          conditions: {
            admissionId,
            estimatedLines: 2,
            origin: "block",
            timed: false,
            version: "firstDraft",
          },
          examBlueprintId: item.examBlueprintId,
          grade,
          itemId,
          text,
          writing: writtenAnswerSchema.shape.writing.parse(
            isJsonObject(item.content) ? item.content.writing : undefined,
          ),
          writingTask: { distinctLines: true, lines: 30, number: 1, points: 30, total: 2 },
        },
        durationMs: 600_000,
        fromLesson: false,
        hour: 12,
        isCorrect: true,
        itemId,
        localDate: today,
        skillId: item.skillId,
        studySessionId: sessionId,
        userId,
        weekday: today.getUTCDay(),
      })
      .returning(),
  );

  // As a submission returns it: the saved grade with the walk core derives for it.
  return {
    attemptId: attempt.id,
    grade: deliverWritingGrade({ grade, previous: null, text }),
    submittedAt: attempt.answeredAt,
    text,
  };
}

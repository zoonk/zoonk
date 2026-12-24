import { Sql, found, prisma, queryRows, sql } from "@zoonk/db";
import {
  answerExplanationFixture,
  libraryStepFixture,
} from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { mockSession } from "../../_test-utils/mock-session";
import { checkPreviewAnswer, getLessonPreview } from "./lesson-preview";

const models = vi.hoisted(() => ({ gradeReply: vi.fn(), gradeTypedAnswer: vi.fn() }));

vi.mock(import("@zoonk/ai/tasks/grading/grade-typed-answer"), () => ({
  gradeTypedAnswer: models.gradeTypedAnswer,
}));

vi.mock(import("@zoonk/ai/tasks/grading/grade-reply"), () => ({ gradeReply: models.gradeReply }));

const TYPED = {
  acceptedAnswers: ["the first day"],
  basis: null,
  keyPoints: ["Ask on day one"],
  question: "When do you ask?",
  sampleAnswer: "The first day it’s late.",
};

/** How many rows name them, in every table that can name a person or a company. */
async function countRows({ organizationId, userId }: { organizationId: string; userId: string }) {
  const columns = await queryRows(
    sql`
    SELECT c.table_name AS "table", c.column_name AS "column"
    FROM information_schema.columns c
    JOIN information_schema.tables t USING (table_schema, table_name)
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      AND c.column_name IN ('user_id', 'organization_id', 'reference_id')
  `,
    { column: "pg/text@1", table: "pg/text@1" },
  );

  const counts = await Promise.all(
    columns.map(async ({ column, table }) => {
      const place = new Sql([`"${table}" WHERE "${column}"::text`], []);

      const [row] = await queryRows(
        sql`SELECT count(*)::int AS count FROM ${place} IN (${organizationId}, ${userId})`,
        { count: "pg/int4@1" },
      );

      return [`${table}.${column}`, row?.count] as const;
    }),
  );

  return Object.fromEntries(counts);
}

function check(world: CompanyWorld, input: object) {
  return checkPreviewAnswer({ input, organizationId: world.organizationId });
}

async function typedStep(world: CompanyWorld, content: object = TYPED) {
  return libraryStepFixture({ content, kind: "typedAnswer", lessonId: world.lessonId });
}

describe("trying a lesson", () => {
  it("plays the whole lesson and grades it for a teammate, and leaves nothing behind", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    const typed = await typedStep(world);
    const { user } = await brandMemberFixture({ organizationId, role: "member" });
    await signInAs(user);

    const before = await countRows({ organizationId, userId: user.id });
    const read = await getLessonPreview({ lessonId: world.lessonId, organizationId });

    if (read.status !== "ready") {
      throw new Error(`Expected the lesson, got ${read.status}`);
    }

    const { lesson, readyAnswers } = read.preview;

    expect(lesson.steps.map(({ id }) => id)).toStrictEqual([...world.stepIds, typed.id]);
    expect(readyAnswers[world.screens.worked.id]?.simpler).toBe(world.buddyAnswer.answer);

    const question = lesson.steps.find((step) => step.id === world.screens.check.id);

    if (question?.kind !== "check") {
      throw new Error("Expected a question");
    }

    const [right, wrong] = [true, false].map(
      (isCorrect) => question.content.options.find((option) => option.isCorrect === isCorrect)?.id,
    );

    await expect(
      check(world, { answer: { kind: "check", optionId: right }, stepId: question.id }),
    ).resolves.toMatchObject({ result: { isCorrect: true } });

    await expect(
      check(world, { answer: { kind: "check", optionId: wrong }, stepId: question.id }),
    ).resolves.toMatchObject({ result: { isCorrect: false, savedMistake: false } });

    await expect(countRows({ organizationId, userId: user.id })).resolves.toStrictEqual(before);
  });

  it("asks no model about someone's own words, and explains a wrong answer already written about", async () => {
    const world = await companyWorld();
    const { id: stepId } = await typedStep(world);

    await answerExplanationFixture({
      explanation: "By then they forgot you.",
      language: "en",
      normalizedAnswer: "next month",
      stepId,
    });

    await signInAs(world.owner);
    const type = (text: string) => check(world, { answer: { kind: "typedAnswer", text }, stepId });

    await expect(type("The first day")).resolves.toMatchObject({
      explanation: null,
      result: { checked: true, isCorrect: true },
    });

    await expect(type("Whenever they like")).resolves.toMatchObject({
      explanation: null,
      result: { checked: false, correctAnswer: TYPED.sampleAnswer },
    });

    await expect(type("Next month")).resolves.toMatchObject({
      explanation: "By then they forgot you.",
      result: { checked: true, isCorrect: false },
    });

    const { id: numberId } = await typedStep(world, {
      ...TYPED,
      acceptedAnswers: ["-3", "x = -3"],
      sampleAnswer: "x = −3",
    });

    const count = (text: string) =>
      check(world, { answer: { kind: "typedAnswer", text }, stepId: numberId });

    await expect(count("−3")).resolves.toMatchObject({ result: { isCorrect: true } });

    await expect(count("3")).resolves.toMatchObject({
      result: { checked: true, isCorrect: false },
    });

    await expect(count("minus three")).resolves.toMatchObject({ result: { checked: false } });

    expect(models.gradeTypedAnswer).not.toHaveBeenCalled();
  });

  it("answers anyone else, and any lesson that isn't the company's or isn't written, as if it weren't there", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    const { organizationId } = world;
    const { member, user } = await brandMemberFixture({ organizationId, role: "admin" });
    const customer = await userFixture();

    const input = { answer: { kind: "check", optionId: "a" }, stepId: world.screens.check.id };

    const attempts = async (lessonId = world.lessonId, stepId = input.stepId) => {
      const answers = await Promise.all([
        getLessonPreview({ lessonId, organizationId }),
        checkPreviewAnswer({ input: { ...input, stepId }, organizationId }),
      ]);

      return answers.map(({ status }) => status);
    };

    const missing = ["notFound", "notFound"];

    await signInAs(user);

    await expect(attempts(other.lessonId, other.screens.check.id)).resolves.toStrictEqual(missing);
    await expect(attempts("nonsense", "nonsense")).resolves.toStrictEqual(["notFound", "invalid"]);

    // A learner's own lesson, made at the company, is nobody else's to read.
    await found(
      prisma.orm.public.Lesson.where({ id: world.otherLessonId }).updateAll({
        ownerId: customer.id,
        visibility: "private",
      }),
    );

    const own = await prisma.orm.public.Step.where({
      lessonId: world.otherLessonId,
    }).firstOrThrow();

    await expect(attempts(world.otherLessonId, own.id)).resolves.toStrictEqual(missing);

    await found(
      prisma.orm.public.Lesson.where({ id: world.otherChapterLessonId }).updateAll({
        contentStatus: "pending",
      }),
    );

    await expect(
      getLessonPreview({ lessonId: world.otherChapterLessonId, organizationId }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await found(prisma.orm.public.Member.where({ id: member.id }).deleteAll());

    await expect(attempts()).resolves.toStrictEqual(missing);

    await signInAs(customer);

    await expect(attempts()).resolves.toStrictEqual(missing);

    await found(prisma.orm.public.User.where({ id: customer.id }).updateAll({ isAnonymous: true }));

    await expect(attempts()).resolves.toStrictEqual(["unauthorized", "unauthorized"]);

    mockSession(null);

    await expect(attempts()).resolves.toStrictEqual(["unauthorized", "unauthorized"]);
  });
});

import { db, eq, foundRow, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getDailySpendBudgetMicros } from "../entitlements/limits";
import { submitFeedback } from "../feedback/submit-feedback";
import { coveredLearner } from "../teams/_test-utils/covered-learner";
import { payForBank } from "./bank-spend";
import { listSkillTests } from "./levels";
import { answerSkillTest, finishSkillTest, getSkillTest } from "./sitting";
import { startSkillTest } from "./start";

/** Somebody who subscribes, as starting a test takes. */
async function subscriberFixture() {
  const user = await userFixture();
  await subscriptionFixture({ referenceId: user.id });
  return user;
}

async function setup() {
  const user = await subscriberFixture();
  mockSession(user.id);
  const org = await aiOrganizationFixture();
  const course = await courseFixture({ isPublished: true, organizationId: org.id });
  const chapter = await libraryChapterFixture();
  const skill = await skillFixture();
  await courseChapterFixture({ chapterId: chapter.id, courseId: course.id });
  await chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id });
  const target = { courseId: course.id, courseLevel: "beginner", kind: "course" } as const;
  const input = { language: "en", moreTime: false, target };
  const field = `en:${course.id}:beginner`;

  const fill = () =>
    Promise.all(
      Array.from({ length: 48 }, (_, index) =>
        itemFixture({
          content: choiceItemContent(),
          field: index < 16 ? field : `${field}:fallback`,
          heldFor: "test",
          skillId: skill.id,
        }),
      ),
    );

  return { chapter, course, fill, input, skill, user };
}

async function open(input: Parameters<typeof startSkillTest>[0]) {
  const opened = await startSkillTest(input);

  if (opened.status !== "ready") {
    throw new Error(opened.status);
  }

  return opened.id;
}

async function read(id: string) {
  const result = await getSkillTest(id);

  if (result.status !== "ready") {
    throw new Error(result.status);
  }

  return result.sitting;
}

const report = (contentId: string) =>
  submitFeedback({
    context: { contentId, contentKind: "item", platform: "web" },
    message: "The two answers say the same thing.",
  });

function studied(chapterId: string, day: number) {
  return { chapterId, completedAt: new Date(Date.UTC(2030, 0, day)), status: "done" as const };
}

describe("skill tests", () => {
  it("tests a course at its levels but its overview, opening on the one last studied", async () => {
    const { chapter, course, user } = await setup();

    const add = async (level: "overview" | "intermediate") => {
      const added = await libraryChapterFixture();
      const { id: skillId } = await skillFixture();
      await courseChapterFixture({ chapterId: added.id, courseId: course.id, level });
      await chapterSkillFixture({ chapterId: added.id, skillId });
      return added;
    };

    const [overview, intermediate] = await Promise.all([add("overview"), add("intermediate")]);

    const levels = async () => {
      const tests = await listSkillTests({ courseId: course.id, language: "en" });

      return tests?.options.map(({ isSuggested, target }) => [
        target.kind === "course" && target.courseLevel,
        isSuggested,
      ]);
    };

    await expect(levels()).resolves.toStrictEqual([
      ["beginner", true],
      ["intermediate", false],
    ]);

    const goal = await goalFixture({ userId: user.id });

    const plan = await planFixture({
      goalId: goal.id,
      items: [studied(chapter.id, 1), studied(intermediate.id, 2)],
    });

    await expect(levels()).resolves.toStrictEqual([
      ["beginner", false],
      ["intermediate", true],
    ]);

    await planItemFixture({ ...studied(overview.id, 3), planId: plan.id });

    await expect(levels()).resolves.toStrictEqual([
      ["beginner", true],
      ["intermediate", false],
    ]);
  });

  it("starts only for a subscriber, and goes on once the subscription ends", async () => {
    const { fill, input, user } = await setup();
    await fill();

    const access = async () =>
      (await listSkillTests({ courseId: input.target.courseId, language: "en" }))?.access;

    await expect(access()).resolves.toBe("open");

    const id = await open(input);

    await db.delete(tables.subscriptions).where(eq(tables.subscriptions.referenceId, user.id));

    await expect(access()).resolves.toBe("plusRequired");
    await expect(startSkillTest(input)).resolves.toStrictEqual({ id, status: "ready" });

    const other = await userFixture();
    mockSession(other.id);

    await expect(startSkillTest(input)).resolves.toStrictEqual({ status: "plusRequired" });

    await expect(
      db.query.skillTests.findFirst({ where: { userId: other.id } }),
    ).resolves.toBeUndefined();
  });

  it("never starts on the Plus a company pays for", async () => {
    const { fill, input } = await setup();
    await fill();
    const { user } = await coveredLearner();
    mockSession(user.id);

    await expect(startSkillTest(input)).resolves.toStrictEqual({ status: "plusRequired" });

    await expect(
      listSkillTests({ courseId: input.target.courseId, language: "en" }),
    ).resolves.toMatchObject({ access: "plusRequired" });
  });

  it("keeps the shared bank available when one learner reports questions", async () => {
    const { input, fill } = await setup();
    const items = await fill();
    const id = await open(input);
    const question = foundRow((await read(id)).next);

    vi.mocked(sendEmail).mockResolvedValue({ data: Response.json({ ok: true }), error: null });
    const sitting = foundRow(await db.query.skillTests.findFirst({ where: { id } }));

    const outside = foundRow(
      items.find((row) => !sitting.questions.some((item) => item.id === row.id)),
    );

    await report(outside.id);
    await report(question.itemId);

    const retired = await db.query.items.findMany({
      columns: { id: true },
      where: { retiredAt: { isNotNull: true }, skillId: outside.skillId },
    });

    expect(retired).toStrictEqual([]);

    mockSession((await subscriberFixture()).id);

    await expect(startSkillTest(input)).resolves.toMatchObject({ status: "ready" });
  });

  it("starts once across two devices, grades the shown order and keeps the result separate from lesson credit", async () => {
    const { chapter, course, user, input, fill } = await setup();
    await fill();
    const options = await listSkillTests({ courseId: input.target.courseId, language: "en" });

    expect(options?.options).toMatchObject([{ openId: null, target: input.target }]);

    const [id, again] = await Promise.all([open(input), open(input)]);

    expect(again).toBe(id);

    const first = await read(id);

    expect(first).toMatchObject({ answered: 0, result: null, stage: "question", total: 24 });
    expect(JSON.stringify(first)).not.toContain("isCorrect");
    expect(JSON.stringify(first)).not.toContain("It follows the rule");
    await expect(finishSkillTest(id)).resolves.toStrictEqual({ status: "invalidItem" });

    const seen = new Set<string>();

    async function answerNext(view: typeof first): Promise<void> {
      if (!view.next) {
        return;
      }

      const { itemId, options: choices } = view.next;
      seen.add(itemId);

      const answer =
        seen.size <= 20
          ? { selectedIndex: choices?.indexOf("Right answer") ?? -1 }
          : { dontKnow: true as const };

      const send = () => answerSkillTest(id, { answer, durationMs: 100, itemId });
      await Promise.all([send(), send()]);
      const updated = await read(id);

      expect(updated.answered).toBe(seen.size);
      expect(updated.result).toBeNull();

      return answerNext(updated);
    }

    await answerNext(first);

    expect((await read(id)).stage).toBe("finish");

    await Promise.all([finishSkillTest(id), finishSkillTest(id)]);
    const finished = await read(id);

    expect(finished.result).toMatchObject({ passed: true, skills: [], topics: [] });

    await expect(startSkillTest(input)).resolves.toStrictEqual({ status: "passed" });

    const certificate = foundRow(
      await db.query.certificates.findFirst({ where: { userId: user.id } }),
    );

    expect(certificate).toMatchObject({
      completedAt: null,
      completedOn: null,
      details: { topics: [chapter.title] },
      issuedAt: null,
      testedAt: new Date(finished.result?.testedAt ?? ""),
      title: course.title,
    });

    mockSession((await subscriberFixture()).id);

    await expect(getSkillTest(id)).resolves.toStrictEqual({ status: "notFound" });
    await expect(finishSkillTest(id)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("pays once per bank run across devices, retries and advance preparation", async () => {
    const { input, user, fill } = await setup();
    const userId = user.id;

    await usageRecordsFixture({
      costMicros: getDailySpendBudgetMicros("plus") - 1_200_000,
      count: 1,
      userId,
    });

    const start = await startSkillTest(input);

    if (start.status !== "write") {
      throw new Error(start.status);
    }

    const run = (workflowRunId: string) =>
      payForBank({ reservationId: start.request.reservationId, userId, workflowRunId });

    await expect(Promise.all([run("first"), run("first")])).resolves.toStrictEqual([true, true]);
    await expect(run("replacement")).resolves.toBe(true);
    await expect(run("another")).resolves.toBe(false);
    await expect(payForBank({ userId, workflowRunId: "ahead" })).resolves.toBe(false);

    const slots = await db.query.usageRecords.findMany({
      where: { kind: "assist", releasedAt: { isNull: true }, userId },
    });

    expect(slots).toHaveLength(1);

    const other = await subscriberFixture();
    mockSession(other.id);

    await expect(startSkillTest(input)).resolves.toMatchObject({ status: "write" });

    await fill();
    await open(input);

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "assist", userId: other.id } }),
    ).resolves.toStrictEqual([]);
  });

  it("times out on the server, withholds unanswered questions on retry and extends the next wait", async () => {
    const { input, fill, skill } = await setup();
    const request = { ...input, moreTime: true };
    const starts = await Promise.all([startSkillTest(request), startSkillTest(request)]);

    expect(starts[0]).toMatchObject({
      request: { batches: [{ count: 48, skillId: skill.id }] },
      status: "write",
    });

    expect(starts[1]).toStrictEqual(starts[0]);

    await fill();
    const id = await open(request);
    const first = foundRow(await db.query.skillTests.findFirst({ where: { id } }));

    expect(first.dueAt).toStrictEqual(new Date(first.startedAt.getTime() + 90 * MS_PER_MINUTE));

    const expire = async (testId: string) => {
      await db
        .update(tables.skillTests)
        .set({ dueAt: new Date(Date.now() - MS_PER_MINUTE) })
        .where(eq(tables.skillTests.id, testId));

      const next = foundRow(first.questions[0]);

      const late = { answer: { dontKnow: true as const }, durationMs: 100, itemId: next.id };

      await expect(answerSkillTest(testId, late)).resolves.toStrictEqual({ status: "invalidItem" });
      expect((await read(testId)).answered).toBe(0);

      await finishSkillTest(testId);
      const { result } = await read(testId);

      expect(result).toMatchObject({
        passed: false,
        score: { questions: 24, right: 0, toPass: 20 },
        topics: [{ skillId: skill.id }],
      });

      return Math.round((Date.parse(result?.retryAt ?? "") - Date.now()) / MS_PER_DAY);
    };

    await expect(expire(id)).resolves.toBe(3);
    await expect(startSkillTest(input)).resolves.toStrictEqual({ status: "retryLater" });

    const offered = { courseId: input.target.courseId, language: "en" };

    await expect(listSkillTests(offered)).resolves.toMatchObject({ options: [{ failedId: id }] });

    await db
      .update(tables.skillTests)
      .set({ finishedAt: new Date(Date.now() - 4 * MS_PER_DAY) })
      .where(eq(tables.skillTests.id, id));

    await expect(listSkillTests(offered)).resolves.toMatchObject({ options: [{ failedId: null }] });

    const nextId = await open(input);
    const next = foundRow(await db.query.skillTests.findFirst({ where: { id: nextId } }));

    expect(new Set([...first.questions, ...next.questions].map((row) => row.id)).size).toBe(48);
    await expect(expire(nextId)).resolves.toBe(14);
  });
});

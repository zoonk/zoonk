import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { createAnytimeMockLearner } from "./anytime-mock-fixtures";
import { expect, test } from "./fixtures";
import { continueToStep } from "./result-steps";
import { openAs } from "./study-flow";

const ESSAY_TEXT =
  "O controle externo da administração pública cabe ao Congresso Nacional, com o auxílio do Tribunal de Contas da União, que julga as contas dos administradores e fiscaliza a aplicação dos recursos federais.";

const OFFLINE_EDIT = `${ESSAY_TEXT} A fiscalização também inclui auditorias.`;
const OTHER_DEVICE_EDIT = `${ESSAY_TEXT} O Congresso exerce o controle externo.`;

async function writtenSitting({ expired }: { expired: boolean }) {
  const { goal, user } = await createAnytimeMockLearner({ plus: true, written: true });

  const [objective, essay] = await Promise.all([
    prisma.orm.public.Item.where({
      examBlueprintId: goal.examBlueprintId,
      format: "multipleChoice",
    }).firstOrThrow(),
    prisma.orm.public.Item.where({
      examBlueprintId: goal.examBlueprintId,
      format: "essay",
    }).firstOrThrow(),
  ]);

  const startedAt = new Date(Date.now() - (expired ? 120_000 : 0));

  // A written test admits its grading when it starts, so the sitting carries that receipt.
  const admission = await prisma.orm.public.WritingAdmission.create({
    extra: false,
    id: randomUUID(),
    itemIds: [essay.id],
    localDate: new Date(startedAt.toISOString().slice(0, 10)),
    userId: user.id,
  });

  const mock = await prisma.orm.public.MockExam.create({
    answers: (answers) =>
      answers.create([{ answer: { text: ESSAY_TEXT }, durationMs: 60_000, itemId: essay.id }]),
    conditions: {
      day: null,
      examQuestions: null,
      fullLength: true,
      partialCredit: "allOrNothing",
      purpose: "practice",
      reused: 0,
      scoring: "raw",
      sections: [
        {
          essays: [],
          itemIds: [objective.id],
          minutes: 1,
          name: "Objective test",
          questions: 1,
          routing: null,
        },
        {
          essays: [essay.id],
          itemIds: [],
          minutes: 1,
          name: "Written test",
          navigation: {
            answerChanges: null,
            forwardOnly: false,
            itemSeconds: null,
            mustAnswer: false,
          },
          questions: 0,
          routing: null,
        },
      ],
      shape: { area: null, day: null, kind: "full" },
      startTime: null,
      timeZone: null,
      timedOutSections: [],
      writingAdmissionId: admission.id,
      wrongPenalty: 1,
    },
    goalId: goal.id,
    sectionIndex: 1,
    sectionStartedAt: startedAt,
    startedAt,
    userId: user.id,
  });

  return { mock, user };
}

test.describe("Mock essays grade after hand-in", () => {
  test("section expiry saves the time spent after the written answer autosaved", async ({
    browser,
  }) => {
    const { mock, user } = await writtenSitting({ expired: false });
    const page = await openAs(browser, user);
    const where = { mockExamId: mock.id };

    try {
      await prisma.orm.public.MockExamAnswer.where(where).updateAndCount({ durationMs: 0 });
      await page.clock.install();
      await page.goto(`/mock/${mock.id}`);
      const answer = page.getByRole("textbox");

      await expectHydrated(answer);
      await answer.fill(OFFLINE_EDIT);

      await expect
        .poll(() => prisma.orm.public.MockExamAnswer.where(where).firstOrThrow())
        .toMatchObject({ answer: { text: OFFLINE_EDIT } });

      await found(
        prisma.orm.public.MockExam.where({ id: mock.id }).updateAll({
          sectionStartedAt: new Date(Date.now() - 60_000),
        }),
      );

      await page.clock.fastForward(60_000);

      await expect(page.getByRole("heading", { name: "Time’s up" })).toBeVisible();

      await expect
        .poll(async () => {
          const stored = await prisma.orm.public.MockExamAnswer.where(where).firstOrThrow();
          return stored.durationMs;
        })
        .toBeGreaterThan(45_000);
    } finally {
      await page.context().close();
    }
  });

  test("a written answer survives a failed save and a stale edit stops the first hand-in", async ({
    browser,
  }) => {
    const { mock, user } = await writtenSitting({ expired: false });
    const page = await openAs(browser, user);
    const where = { mockExamId: mock.id };
    const url = `/mock/${mock.id}`;
    let offline = true;

    try {
      await page.route("**/*", async (route) => {
        const request = route.request();

        if (
          offline &&
          request.method() === "POST" &&
          request.headers()["next-action"] &&
          (request.postData() ?? "").includes('"itemId"')
        ) {
          await route.abort();
          return;
        }

        await route.fallback();
      });

      await page.goto(url);
      const answer = page.getByRole("textbox");

      await expectHydrated(answer);

      await expect(answer).toHaveValue(ESSAY_TEXT);

      await answer.fill(OFFLINE_EDIT);
      await page.reload();

      await expect(answer).toHaveValue(OFFLINE_EDIT);

      await expect(
        prisma.orm.public.MockExamAnswer.where(where).firstOrThrow(),
      ).resolves.toMatchObject({ answer: { text: ESSAY_TEXT } });

      offline = false;

      await expect
        .poll(() => prisma.orm.public.MockExamAnswer.where(where).firstOrThrow())
        .toMatchObject({ answer: { text: OFFLINE_EDIT } });

      // Hold the next edit until the hand-in flushes it.
      await page.clock.install();
      await page.clock.pauseAt(new Date(Date.now() + 1000));
      await answer.fill(ESSAY_TEXT);

      const other = await openAs(browser, user);

      try {
        await other.goto(url);
        const otherAnswer = other.getByRole("textbox");

        await expectHydrated(otherAnswer);
        await otherAnswer.fill(OTHER_DEVICE_EDIT);

        await expect
          .poll(() => prisma.orm.public.MockExamAnswer.where(where).firstOrThrow())
          .toMatchObject({ answer: { text: OTHER_DEVICE_EDIT } });
      } finally {
        await other.context().close();
      }

      await page.getByRole("button", { exact: true, name: "Hand in" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Hand in" }).click();

      await expect(page.getByText("An answer wasn’t saved.")).toBeVisible();

      await expect(
        prisma.orm.public.MockExam.where({ id: mock.id }).first(),
      ).resolves.toMatchObject({ status: "active" });

      await expect(
        prisma.orm.public.MockExamAnswer.where(where).firstOrThrow(),
      ).resolves.toMatchObject({ answer: { text: OTHER_DEVICE_EDIT } });
    } finally {
      await page.context().close();
    }
  });

  for (const mode of ["expired", "section"] as const) {
    test(`${mode} timeout waits for See result before scheduling grading`, async ({ browser }) => {
      const expired = mode === "expired";
      const { mock, user } = await writtenSitting({ expired });
      const page = await openAs(browser, user);
      const gradingRequests: string[] = [];
      const sectionRequests: string[] = [];

      if (!expired) {
        await page.clock.install();
      }

      // Here a two-argument action is finish or essay grading; the automatic section submit has three.
      await page.route("**/*", async (route) => {
        const request = route.request();
        const body = request.postData() ?? "";

        if (
          request.method() === "POST" &&
          request.headers()["next-action"] &&
          /^\["[\w-]+",\d+,"[^"\]]+"\]$/u.test(body)
        ) {
          sectionRequests.push(body);
        }

        if (
          request.method() === "POST" &&
          request.headers()["next-action"] &&
          /^\["[\w-]+","[^"\]]+"\]$/u.test(body)
        ) {
          gradingRequests.push(body);
          await route.abort();
          return;
        }

        await route.fallback();
      });

      await page.goto(`/mock/${mock.id}`);

      if (!expired) {
        await expect(page.getByRole("timer", { exact: true, name: "Time left" })).toBeVisible();

        await found(
          prisma.orm.public.MockExam.where({ id: mock.id }).updateAll({
            sectionStartedAt: new Date(Date.now() - 60_000),
          }),
        );

        await page.clock.fastForward(120_000);
      }

      await expect(page.getByRole("heading", { name: "Time’s up" })).toBeVisible();
      await expect(page.getByLabel("Your answer")).toBeHidden();

      await expect(
        prisma.orm.public.MockExamAnswer.where({ mockExamId: mock.id }).firstOrThrow(),
      ).resolves.toMatchObject({ answer: { text: ESSAY_TEXT } });

      await expect(
        prisma.orm.public.MockExam.where({ id: mock.id }).first(),
      ).resolves.toMatchObject({ status: "active" });

      await expect(
        countRows(prisma.orm.public.Attempt.where({ mockExamId: mock.id })),
      ).resolves.toBe(0);

      expect(gradingRequests).toHaveLength(0);
      expect(sectionRequests).toHaveLength(0);

      await page.getByRole("button", { name: "See result" }).click();

      await expect(page.getByRole("heading", { level: 1, name: /^Mock exam 1/u })).toBeVisible();

      await expect
        .poll(() => prisma.orm.public.MockExam.where({ id: mock.id }).first())
        .toMatchObject({ status: "finished" });

      await continueToStep(page, "Controle externo");

      await expect(page.getByText(/Grading it with the exam’s rubric/u)).toBeVisible();
      await expect(page.getByRole("button", { name: "Grade it" })).toBeHidden();
      expect(gradingRequests).toHaveLength(0);
      expect(sectionRequests).toHaveLength(1);

      await expect(
        countRows(prisma.orm.public.Attempt.where({ mockExamId: mock.id })),
      ).resolves.toBe(1);

      // Simulate the workflow exhausting its attempts without saving a grade.
      await prisma.orm.public.FollowUp.where({
        key: mock.id,
        kind: "gradeMockEssays",
      }).deleteAndCount();

      await page.getByRole("button", { name: "Grade it" }).click();

      await expect(page.getByText("That didn’t go through. Try again in a moment.")).toBeVisible();
      await expect.poll(() => gradingRequests.length).toBe(1);

      const skip = page
        .getByRole("button", { exact: true, name: "Skip" })
        .or(page.getByRole("link", { exact: true, name: "Skip" }));

      await skip.click();

      await expect(page.getByRole("button", { name: "Grade it" })).toBeHidden();

      await expect(
        prisma.orm.public.MockExamAnswer.where({ mockExamId: mock.id }).firstOrThrow(),
      ).resolves.toMatchObject({ answer: { text: ESSAY_TEXT } });

      expect(gradingRequests).toHaveLength(1);

      await page.context().close();
    });
  }
});

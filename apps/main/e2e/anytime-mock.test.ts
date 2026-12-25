import { type Page } from "@playwright/test";
import { writtenAnswerSchema } from "@zoonk/core/exams/essays/writing-contract";
import { db, eq, foundRow, jsonAt, sameAs, tables } from "@zoonk/db";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { isJsonObject } from "@zoonk/utils/json";
import { WRITTEN_ESSAY } from "./anytime-mock-exams";
import { answerMockQuestions, createAnytimeMockLearner } from "./anytime-mock-fixtures";
import { expect, test } from "./fixtures";
import { followRun } from "./generation-run";
import { continueToStep } from "./result-steps";
import { openAs } from "./study-flow";
import { seedMockStop } from "./study-set";

async function confirmMockHandIn(page: Page) {
  const mockId = new URL(page.url()).pathname.split("/").at(-1);

  const submitted = page.waitForResponse((response) => {
    const request = response.request();

    if (request.method() !== "POST" || request.url() !== page.url()) {
      return false;
    }

    const input: unknown = request.postDataJSON();

    return (
      Array.isArray(input) &&
      input[0] === mockId &&
      typeof input[1] === "number" &&
      input[2] === "UTC"
    );
  });

  await page.getByRole("alertdialog").getByRole("button", { name: "Hand in" }).click();
  await submitted;
}

/** The mock's essay graded as the grader would save it, without a model call. */
async function addMockEssayGrade({
  blueprintId,
  mockId,
  text,
  userId,
}: {
  blueprintId: string | null;
  mockId: string;
  text: string;
  userId: string;
}) {
  const essay = foundRow(
    await db.query.items.findFirst({
      where: { examBlueprintId: sameAs(blueprintId), format: "essay" },
    }),
  );

  const sitting = foundRow(await db.query.mockExams.findFirst({ where: { id: mockId } }));
  const conditions = sitting.conditions as { writingAdmissionId?: string };

  await db
    .insert(tables.attempts)
    .values({
      answer: {
        conditions: {
          admissionId: conditions.writingAdmissionId ?? "",
          estimatedLines: 4,
          origin: "mock",
          timed: true,
          version: "firstDraft",
        },
        examBlueprintId: essay.examBlueprintId,
        grade: {
          criteria: [
            {
              comment: "Clear thesis.",
              id: "thesis",
              level: "strong",
              name: "Thesis",
              quote: null,
            },
          ],
          errors: [],
          ignoredFrom: null,
          kind: "levels",
          nextStep: {
            criterionId: "thesis",
            example: null,
            quote: null,
            text: "Back the thesis with the law.",
          },
          progress: null,
        },
        itemId: essay.id,
        mockPrompt: {
          area: "Mathematics",
          context: WRITTEN_ESSAY.context,
          question: WRITTEN_ESSAY.question,
        },
        text,
        writing: writtenAnswerSchema.shape.writing.parse(
          isJsonObject(essay.content) ? essay.content.writing : undefined,
        ),
      },
      durationMs: 60_000,
      fromLesson: false,
      hour: 12,
      isCorrect: true,
      itemId: essay.id,
      localDate: new Date(new Date().toISOString().slice(0, 10)),
      mockExamId: mockId,
      userId,
      weekday: 1,
    });

  return essay;
}

test.describe("Mocks whenever the learner wants", () => {
  test("the full exam with its written test: the essay on its own clock, the score at once, then the essay's grade", async ({
    browser,
  }) => {
    const { answers, goal, user } = await createAnytimeMockLearner({ plus: true, written: true });
    const page = await openAs(browser, user);

    const essayText =
      "O controle externo da administração pública cabe ao Congresso Nacional, com o auxílio do Tribunal de Contas da União, que julga as contas dos administradores e fiscaliza a aplicação dos recursos federais.";

    await page.goto("/mock/new");

    const exam = page.getByRole("radiogroup", { name: "The exam" });

    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Start" })).toBeDisabled();

    await exam.getByRole("radio", { name: /^Both tests/u }).click();

    await expect(exam.getByRole("radio", { name: /^Both tests/u })).toBeChecked();

    await page.getByRole("button", { name: "Start" }).click();

    await expect(page.getByRole("timer", { name: "Time left" })).toBeVisible();

    await answerMockQuestions({ answers, knows: () => true, page });
    await page.getByRole("button", { name: "Hand in section" }).click();
    await confirmMockHandIn(page);

    await expect(page.locator('[data-slot="mock-meta"]')).toContainText("Prova discursiva");

    await expect(page.getByRole("timer", { name: "Time left" })).toHaveText(
      /^(?:30:00|29:[0-5]\d)$/u,
    );

    await expect(page.getByRole("heading", { level: 2, name: "Controle externo" })).toBeVisible();
    await expect(page.getByText(WRITTEN_ESSAY.question)).toBeVisible();

    const answer = page.getByLabel("Your answer");

    await answer.fill(essayText);
    await page.getByRole("button", { exact: true, name: "Not sure" }).click();

    await expect(page.getByText(/^about \d+ of 30 lines$/u)).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Hand in" }).click();

    // The server accepts the hand-in, but this tab never receives the response.
    const accepted = Promise.withResolvers<number>();

    await page.route(page.url(), async (route) => {
      const request = route.request();
      const input: unknown = request.method() === "POST" ? request.postDataJSON() : null;

      if (Array.isArray(input) && input[1] === 1) {
        const response = await route.fetch();
        accepted.resolve(response.status());
        await route.abort();
        return;
      }

      await route.fallback();
    });

    await page.getByRole("alertdialog").getByRole("button", { name: "Hand in" }).click();

    await expect(accepted.promise).resolves.toBe(200);

    await page.reload();

    await expect(
      page.getByRole("heading", { level: 1, name: /^Mock exam 1\s*8 of 8$/u }),
    ).toBeVisible();

    const mockId = /\/mock\/(?<id>[\w-]+)$/u.exec(page.url())?.groups?.id ?? "";

    await expect
      .poll(() =>
        db.query.mockExamAnswers.findFirst({
          where: { RAW: (row) => jsonAt(row.answer).eq({ text: essayText }), mockExamId: mockId },
        }),
      )
      .toMatchObject({ flagged: true });

    await continueToStep(page, "Controle externo");

    await expect(page.getByText("Not sure", { exact: true })).toBeVisible();
    await expect(page.getByText(/Grading it with the exam’s rubric/u)).toBeVisible();
    await expect(page.getByRole("button", { name: "Grade it" })).toBeHidden();

    const essay = await addMockEssayGrade({
      blueprintId: goal.examBlueprintId,
      mockId,
      text: essayText,
      userId: user.id,
    });

    await expect(page.getByText("Back the thesis with the law.")).toBeVisible();

    await db.delete(tables.items).where(eq(tables.items.id, essay.id));
    await page.reload();

    await expect(page.getByRole("heading", { level: 1, name: /^Mock exam 1/u })).toBeVisible();

    await continueToStep(page, "Thesis");

    await expect(
      page.getByText("Prova discursiva · Controle externo", { exact: true }),
    ).toBeVisible();

    await expect(page.getByText("Not sure", { exact: true })).toBeVisible();
    await expect(page.getByText("Back the thesis with the law.")).toBeVisible();

    // The rest of the answer's feedback opens inside its step, and Back returns to it.
    await page.getByRole("button", { exact: true, name: "See feedback" }).click();

    await expect(page.getByRole("button", { name: /^Your text/u })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Back" }).click();

    await expect(page.getByText("Back the thesis with the law.")).toBeVisible();
  });

  test("on a wide screen, the last answer's way on pressed while the mock settles waits for it, before or after the grade lands", async ({
    browser,
  }) => {
    const { answers, goal, user } = await createAnytimeMockLearner({ plus: true, written: true });
    const page = await openAs(browser, user);
    const essayText = "O Tribunal de Contas da União auxilia o Congresso no controle externo.";

    try {
      await page.setViewportSize({ height: 900, width: 1440 });
      await page.goto("/mock/new");

      await page
        .getByRole("radiogroup", { name: "The exam" })
        .getByRole("radio", { name: /^Both tests/u })
        .click();

      await page.getByRole("button", { name: "Start" }).click();
      await answerMockQuestions({ answers, knows: () => true, page });
      await page.getByRole("button", { name: "Hand in section" }).click();
      await confirmMockHandIn(page);

      await expect(page.getByRole("alertdialog")).toBeHidden();
      await expect(page.getByRole("heading", { level: 2, name: "Controle externo" })).toBeVisible();

      await page.getByLabel("Your answer").fill(essayText);
      await page.getByRole("button", { exact: true, name: "Hand in" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Hand in" }).click();

      await expect(page.getByRole("heading", { level: 1, name: /^Mock exam 1/u })).toBeVisible();

      const reportUrl = page.url();
      const mockId = new URL(reportUrl).pathname.split("/").at(-1) ?? "";

      const status = async () => {
        const sitting = foundRow(await db.query.mockExams.findFirst({ where: { id: mockId } }));
        return sitting.status;
      };

      // Hold the settlement: the report reads a handed-in mock as still settling.
      const hold = async () => {
        await expect.poll(status).toBe("finished");

        await db
          .update(tables.mockExams)
          .set({ status: "handedIn" })
          .where(eq(tables.mockExams.id, mockId));

        await page.goto(reportUrl);

        await expect(page.getByRole("img", { name: /^Step 1 of \d+$/u })).toBeVisible();
      };

      const settle = () =>
        db
          .update(tables.mockExams)
          .set({ status: "finished" })
          .where(eq(tables.mockExams.id, mockId))
          .returning()
          .then(foundRow);

      // Skip past a grade still on its way, or Continue while this tab grades it.
      const wayOnPending = page.getByRole("button", { name: /^(?:Continue|Skip)$/u });
      const goOn = page.getByRole("button", { exact: true, name: "Continue" });
      const seeFeedback = page.getByRole("button", { exact: true, name: "See feedback" });

      // Pressed before the grade lands: the press outlives the bar the grade changes.
      await hold();
      await continueToStep(page, "Controle externo");
      await wayOnPending.click();

      await addMockEssayGrade({
        blueprintId: goal.examBlueprintId,
        mockId,
        text: essayText,
        userId: user.id,
      });

      await expect(seeFeedback).toBeVisible();
      await expect(page).toHaveURL(reportUrl);

      await settle();

      await expect(seeFeedback).toBeHidden();

      // Pressed after it lands: the quiet way on waits for the settlement too.
      await hold();
      await continueToStep(page, "Thesis");

      await expect(seeFeedback).toBeVisible();

      await goOn.click();

      await expect(goOn).toHaveAttribute("aria-busy", "true");
      await expect(page).toHaveURL(reportUrl);

      await settle();

      await expect(seeFeedback).toBeHidden();

      // A move of the learner's own takes the waiting press back: the report stays theirs to read.
      await hold();
      await continueToStep(page, "Thesis");
      await goOn.click();

      await expect(goOn).toHaveAttribute("aria-busy", "true");

      await page.getByRole("button", { exact: true, name: "Back" }).click();
      await continueToStep(page, "Thesis");

      await expect(seeFeedback).toBeVisible();
      await expect(goOn).not.toHaveAttribute("aria-busy", "true");
    } finally {
      await page.context().close();
    }
  });

  test("a mock stop follows its paper after a long queue and offers Start when it is written", async ({
    browser,
  }) => {
    const { blueprint, goal, skills, user } = await createAnytimeMockLearner({
      plus: true,
      questionsPerSkill: 0,
    });

    await seedMockStop(goal.id);
    const runId = "scheduled-paper";
    const namespace = `mock-paper:${goal.id}:${JSON.stringify(["full", null, null])}`;
    const events = [{ at: Date.now(), status: "started", step: "writeMockQuestions" }];
    const page = await openAs(browser, user);

    try {
      await page.clock.install();
      await followRun({ events, page, runId });

      const starting = { generationId: null, namespace: null, status: "starting" };
      let claimed = false;

      await page.route(
        (url) => url.pathname === `/v1/goals/${goal.id}/mock-writing`,
        (route) =>
          route.fulfill({
            json: claimed ? { generationId: runId, namespace, status: "writing" } : starting,
          }),
      );

      const lookup = page.waitForResponse(
        (response) => new URL(response.url()).pathname === `/v1/goals/${goal.id}/mock-writing`,
      );

      await page.goto("/today");
      await page.getByRole("link", { exact: true, name: "Start" }).click();
      const start = page.getByRole("button", { exact: true, name: "Start" });

      await expect(start).toBeEnabled();

      await page.reload();

      await expect(start).toBeEnabled();

      await expect(db.$count(tables.mockExams, eq(tables.mockExams.goalId, goal.id))).resolves.toBe(
        0,
      );

      await expect(
        db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({ requestedMock: null });

      await start.click();
      const response = await lookup;

      expect(new URL(response.url()).searchParams.get("source")).toBe("plan");

      await page.clock.fastForward(60_000);

      const writing = page.getByRole("progressbar", { name: "Getting your mock exam ready" });

      await expect(page.getByText("Getting your mock exam ready", { exact: true })).toBeVisible();
      await expect(writing).toBeHidden();
      await expect(page.getByText(/About .* left/u)).toBeHidden();

      await page.goto("/today");
      await page.getByRole("link", { exact: true, name: "Start" }).click();

      await expect(page.getByText("Getting your mock exam ready", { exact: true })).toBeVisible();
      await expect(writing).toBeHidden();
      await expect(start).toBeDisabled();

      const stream = page.waitForRequest(
        (request) =>
          request.method() === "GET" &&
          new URL(request.url()).pathname === `/v1/generations/${runId}/events`,
      );

      claimed = true;
      const request = await stream;

      expect(new URL(request.url()).searchParams.get("namespace")).toBe(namespace);

      await expect(writing).toBeVisible();
      await expect(page.getByText(/Writing the questions.*About .* left/u)).toBeVisible();

      await expect(page.getByRole("link", { name: "Leave" })).toBeVisible();
      await expect(start).toBeDisabled();

      await Promise.all(
        skills.flatMap((skill) =>
          Array.from({ length: 4 }, (_, index) =>
            itemFixture({
              content: choiceItemContent(`${skill.name}, question ${index + 1}?`),
              examBlueprintId: blueprint.id,
              mockOnly: true,
              skillId: skill.id,
            }),
          ),
        ),
      );

      events.push({ at: Date.now(), status: "completed", step: "mockPaperReady" });

      await expect(start).toBeEnabled();

      await expect(db.$count(tables.mockExams, eq(tables.mockExams.goalId, goal.id))).resolves.toBe(
        0,
      );

      await start.click();

      await expect(page.getByRole("timer", { name: "Time left" })).toBeVisible();
    } finally {
      await page.context().close();
    }
  });
});

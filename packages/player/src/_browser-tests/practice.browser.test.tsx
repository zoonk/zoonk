import { type LessonPlaceInput } from "@zoonk/core/lesson-player/lesson-place-contract";
import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { dragOnto, expectVerdict, openExplain } from "../_test-utils/activity-player";
import { practiceStep } from "../_test-utils/practice-steps";
import {
  buildAdapters,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, teachingStep } from "../preview/preview-steps";

const updateLessonPlace = async () => ({ status: "updated" as const });

function button(name: string | RegExp) {
  return page.getByRole("button", { name });
}

function resumePractice(
  lesson: ReturnType<typeof buildLesson>,
  saved: ReturnType<typeof runAnswer>,
) {
  const place: LessonPlaceInput["place"] = {
    atMap: false,
    examples: [],
    guesses: [],
    missing: [],
    round: 0,
    samples: [],
    stepId: saved.stepId,
    view: "debrief",
  };

  const resume = [saved];

  const adapters = buildAdapters(lesson, {
    startLesson: async () => ({ ...startedRun({ answers: resume }), place }),
    updateLessonPlace,
  });

  renderLessonPlayer({ adapters, lesson, place, resume });
}

describe("Hands-on practice", () => {
  it("keeps the first person's mark when the second person is checked", async () => {
    renderLessonPlayer({
      lesson: buildLesson([activityStep({ content: engineModeFixtures.scene.response })]),
    });

    await button(/^Continue/u).click();

    await button(/Chamar/u)
      .first()
      .click();

    await button("Respondeu").click();

    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");

    await button(/Chamar/u).click();
    await button("Sem resposta").last().click();
    await button(/^Check/u).click();
    await expectVerdict("Correct!");
  });

  it("clears the rod or explicit none on evidence changes and grades the second variant", async () => {
    renderLessonPlayer({
      lesson: buildLesson([activityStep({ content: engineModeFixtures.scene.rodsB })]),
    });

    await button(/^Continue/u).click();
    await button("Bastão A").click();
    await button("Desligado").click();

    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");

    await button("Nenhum").click();
    await button(/Perto/u).click();

    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");

    await button("Bastão B").click();
    await button(/^Check/u).click();
    await expectVerdict("Correct!");
  });

  it("resumes a sketch with undoable strokes and gates completion on the ink left", async () => {
    const step = activityStep({ content: activityContentFixtures.sketch });
    const lesson = buildLesson([step]);

    const place: LessonPlaceInput["place"] = {
      atMap: false,
      draft: {
        answer: {
          kind: "sketch",
          strokes: [
            [
              { x: 0, y: 0 },
              { x: 0.3, y: 0 },
            ],
            [
              { x: 1, y: 1 },
              { x: 1, y: 0.7 },
            ],
          ],
        },
        revision: 2,
        shown: 0,
        work: {},
      },
      examples: [],
      guesses: [],
      missing: [],
      round: 0,
      samples: [],
      stepId: step.id,
      view: "exercise",
    };

    const adapters = buildAdapters(lesson, {
      startLesson: async () => ({ ...startedRun({ answers: [] }), place }),
      updateLessonPlace,
    });

    renderLessonPlayer({ adapters, lesson, place });

    await expect.element(button(/^See result/u)).not.toHaveAttribute("aria-disabled", "true");

    await button("Undo").click();

    await expect.element(button(/^See result/u)).toHaveAttribute("aria-disabled", "true");

    await button("Undo").click();

    await expect.element(button("Undo")).toBeDisabled();
  });

  it("reuses a lost sketch submission only until the reopened drawing changes", async () => {
    const step = activityStep({ content: activityContentFixtures.sketch });

    const lesson = {
      ...buildLesson([step]),
      deferredPractice: { runId: crypto.randomUUID(), stepId: step.id },
    };

    const adapters = buildAdapters(lesson);
    const checkStep = vi.mocked(adapters.checkStep);

    checkStep
      .mockRejectedValueOnce(new Error("response lost"))
      .mockRejectedValueOnce(new Error("offline"));

    renderLessonPlayer({ adapters, lesson });
    await button(/^Open practice/u).click();
    const pad = page.getByRole("img", { name: "Drawing pad" });
    await dragOnto(pad, pad, { targetPosition: { x: 8, y: 8 } });
    const submit = button(/^See result/u);
    await submit.click();

    await expect.element(page.getByText(/couldn’t check your answer/u)).toBeVisible();

    await submit.click();

    await expect.element(page.getByText(/couldn’t check your answer/u)).toBeVisible();

    await dragOnto(pad, pad, { targetPosition: { x: 16, y: 80 } });
    await submit.click();

    await expect
      .element(page.getByText(activityContentFixtures.sketch.check.explanation))
      .toBeVisible();

    await expect
      .element(page.getByRole("region", { name: "Answer feedback" }))
      .not.toBeInTheDocument();

    const attempts = checkStep.mock.calls.map(([input]) => input.attemptId);

    expect(attempts).toHaveLength(3);
    expect(attempts[1]).toBe(attempts[0]);
    expect(attempts[2]).not.toBe(attempts[0]);
  });

  it("restores both sketch points in the feedback band even though a drawing has no score", async () => {
    const step = activityStep({ content: activityContentFixtures.sketch });
    const lesson = buildLesson([step, teachingStep("check")]);

    const drawing = {
      kind: "sketch" as const,
      strokes: [
        [
          { x: 0, y: 0 },
          { x: 1, y: 1 },
        ],
      ],
    };

    const saved = runAnswer({
      answer: { answer: drawing, kind: "activity" },
      isCorrect: false,
      stepId: step.id,
    });

    const points = ["The rim is oval.", "Join the handle to the cup."];

    saved.result = {
      ...saved.result,
      checked: false,
      readings: { ...drawing, assessment: { points, right: false, subject: "drawing" } },
    };

    resumePractice(lesson, saved);
    const feedback = page.getByRole("region", { name: "Answer feedback" });

    await expect.element(feedback.getByText("Almost there")).toBeVisible();
    await expect.element(feedback.getByText("The rim is oval.")).toBeVisible();
    await expect.element(feedback.getByText("Join the handle to the cup.")).toBeVisible();

    const panel = await openExplain();

    await expect.element(panel.getByText("Join the handle to the cup.")).toBeVisible();
  });

  it("restores feedback on a spoken phrase without grading the recording", async () => {
    const step = activityStep({ content: activityContentFixtures.speak });
    const transcript = "We could share a calendar.";

    const feedback = {
      explanation: "You name a concrete change.",
      kind: "strength" as const,
      quote: "share a calendar",
    };

    const saved = runAnswer({
      answer: { answer: { kind: "assignment", pairs: { transcript } }, kind: "activity" },
      isCorrect: false,
      stepId: step.id,
    });

    saved.result = {
      ...saved.result,
      checked: false,
      readings: { feedback, kind: "speak", transcript },
    };

    resumePractice(buildLesson([step, teachingStep("check")]), saved);

    await expect.element(page.getByText(feedback.explanation)).toBeVisible();

    await expect
      .element(page.getByRole("region", { name: "Answer feedback" }))
      .not.toBeInTheDocument();
  });

  it("leaves speaking open before asking for the microphone and continues to the next check", async () => {
    const step = activityStep({ content: activityContentFixtures.speak });
    const lesson = buildLesson([step, teachingStep("check")]);
    const microphone = vi.spyOn(navigator.mediaDevices, "getUserMedia");

    const checkStep = vi.fn<ReturnType<typeof buildAdapters>["checkStep"]>(
      async ({ practiceAction }) => ({
        result: {
          ...runAnswer({ stepId: step.id }).result,
          checked: false,
          practiceStatus: practiceAction === "prepare" ? ("ready" as const) : ("deferred" as const),
        },
        status: "checked" as const,
      }),
    );

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });
    await button(/^Start/u).click();
    await button(/^Not now/u).click();

    await expect.element(page.getByText(/What does the electron/u)).toBeVisible();
    expect(microphone).not.toHaveBeenCalled();

    expect(checkStep).toHaveBeenLastCalledWith(
      expect.objectContaining({ practiceAction: "defer", recording: undefined, stepId: step.id }),
    );
  });

  it("grades the selected position and typed measurement only after both are supplied", async () => {
    const content = {
      check: {
        answer: 2.5,
        explanation: "Two and a half guide lengths.",
        inputs: [
          { name: "cover", value: 1 },
          { name: "length", value: 2.5 },
        ],
        kind: "numeric" as const,
        output: "record",
        question: "How long?",
        tolerance: { kind: "absolute" as const, value: 0 },
        unit: "cm",
      },
      fields: {
        outputs: [
          { formula: "cover*length", id: "record", label: "Measurement" },
          {
            formula: "cover",
            id: "strip",
            label: "Strip",
            states: [
              { label: "Hidden", value: 0 },
              { label: "Exposed", value: 1 },
            ],
          },
        ],
        shapes: {
          alt: "A strip under a cover and a movable guide",
          items: [
            { kind: "line" as const, opacity: "cover", x: "20", x2: "70", y: "40", y2: "40" },
            { kind: "line" as const, x: "20*guide", x2: "20*guide+20", y: "55", y2: "55" },
          ],
        },
        variables: [
          {
            choices: [
              { label: "Lift", value: 1 },
              { label: "Lower", value: 0 },
            ],
            initial: 0,
            label: "Cover",
            max: 1,
            min: 0,
            name: "cover",
            step: 1,
          },
          {
            control: "stepper" as const,
            initial: 1,
            label: "Guide",
            max: 4,
            min: 1,
            name: "guide",
            step: 1,
          },
          {
            control: "answer" as const,
            initial: 0,
            label: "Length",
            max: 10,
            min: 0,
            name: "length",
            step: 0.5,
            unit: "cm",
          },
        ],
      },
      practice: activityContentFixtures.sheet.practice,
      prompt: "Measure the exposed strip",
      template: "formulaModel" as const,
    };

    renderLessonPlayer({ lesson: buildLesson([activityStep({ content })]) });
    await button(/^Continue/u).click();

    await expect.element(page.getByText("How long?", { exact: true })).toBeVisible();

    const field = page.getByRole("textbox", { name: "Length" });
    await button("Lift").click();

    await expect.element(page.getByText("Exposed", { exact: true })).toBeVisible();
    await expect.element(field).toHaveValue("");
    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");

    await field.fill("24");

    await expect.element(page.getByText("Exposed", { exact: true })).toBeVisible();
    await expect.element(page.getByText("0, 0.5, …, 10")).toBeVisible();
    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");

    await field.clear();
    await button("Increase Guide").click();

    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");

    await field.fill("2.5");
    await button("Increase Guide").click();
    await button(/^Check/u).click();

    await expect.element(page.getByText("Two and a half guide lengths.")).toBeVisible();
  });

  it("keeps the learner’s writing and retries a lost revision under one attempt", async () => {
    const content = activityContentFixtures.shortWriting;
    const lesson = buildLesson([activityStep({ content }), teachingStep("check")]);
    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });
    await button(/^Continue/u).click();
    const field = page.getByRole("textbox", { name: "Team message" });
    const submit = button(/^See result/u);
    await field.fill("Anyone free?");

    await expect.element(submit).toHaveAttribute("aria-disabled", "true");

    const check = vi.mocked(adapters.checkStep);
    const failed = page.getByText("We couldn’t check your answer this time. Try again.");
    check.mockResolvedValueOnce({ status: "failed" });
    await field.fill("Sam, are you there?");
    await submit.click();

    await expect.element(failed).toBeVisible();

    const first = "Sam, do you have a minute?";
    await field.fill(first);
    await submit.click();

    await expect.element(page.getByText(first)).toBeVisible();
    await expect.element(page.getByText("Sam, could you send me the price list?")).toBeVisible();

    await button("Try again").click();

    await expect.element(field).toHaveValue(first);

    const revised = "Sam, can you send the prices?";

    const feedback = {
      explanation: "Naming the prices makes the request clear.",
      kind: "strength" as const,
      quote: "send the prices",
    };

    const result = runAnswer({ stepId: "writing" }).result;

    check.mockResolvedValueOnce({ status: "failed" });
    await submit.click();

    await expect.element(failed).toBeVisible();

    check.mockRejectedValueOnce(new Error("Lost reply"));

    check.mockResolvedValueOnce({
      result: {
        ...result,
        checked: false,
        isCorrect: false,
        readings: { feedback, kind: "shortWriting", parts: [{ id: "message", text: revised }] },
      },
      status: "checked",
    });

    await field.fill(revised);
    await submit.click();

    await expect.element(failed).toBeVisible();
    await expect.element(field).toHaveValue(revised);

    await submit.click();

    await expect.element(page.getByText(feedback.quote)).toBeVisible();
    await expect.element(page.getByText(feedback.explanation)).toBeVisible();
    expect(page.getByText("Sam, could you send me the price list?").query()).toBeNull();
    expect(page.getByLabelText("Answer feedback").query()).toBeNull();

    await button("Try again").click();
    await submit.click();

    await expect.element(page.getByText(revised)).toBeVisible();

    const [draft, saved, repeated, edited, resent, next] = check.mock.calls.map(
      ([input]) => input.attemptId,
    );

    expect(check).toHaveBeenCalledTimes(6);
    expect(saved).not.toBe(draft);
    expect(repeated).not.toBe(saved);
    expect(edited).not.toBe(repeated);
    expect(resent).toBe(edited);
    expect(next).not.toBe(resent);
  });

  it("keeps an unfinished revision separate from the submitted result across visits", async () => {
    const step = activityStep({ content: activityContentFixtures.shortWriting });
    const lesson = buildLesson([step, teachingStep("check")]);
    const update = vi.fn(async (_input: LessonPlaceInput) => updateLessonPlace());
    const adapters = buildAdapters(lesson, { updateLessonPlace: update });
    const view = renderLessonPlayer({ adapters, lesson });
    const field = page.getByRole("textbox", { name: "Team message" });
    const first = "Sam, do you have a minute?";
    const revision = "Sam, could you send me the updated prices?";
    await button(/^Continue/u).click();
    await field.fill(first);
    await button(/^See result/u).click();
    await button("Try again").click();
    await field.fill(revision);
    await button("Previous screen").click();

    await expect.element(page.getByText(first)).toBeVisible();

    view.unmount();
    localStorage.clear();
    const sent = vi.mocked(adapters.checkStep).mock.calls[0]?.[0];
    const checked = await vi.mocked(adapters.checkStep).mock.results[0]?.value;

    if (!sent || checked?.status !== "checked") {
      throw new Error("No writing result");
    }

    const saved = runAnswer({ ...sent, isCorrect: false });
    const resume = [{ ...saved, result: { ...saved.result, ...checked.result } }];
    const place = update.mock.lastCall?.[0].place;

    vi.mocked(adapters.startLesson).mockResolvedValue({
      ...startedRun({ answers: resume }),
      place,
    });

    renderLessonPlayer({ adapters, lesson, place, resume });

    await expect.element(page.getByText(first)).toBeVisible();

    await button("Try again").click();

    await expect.element(field).toHaveValue(revision);

    await button(/^See result/u).click();

    await expect.element(page.getByText(revision)).toBeVisible();
    expect(update.mock.lastCall?.[0].place.retry?.draft).toBeUndefined();
  });

  it("reopens the last complete allocation without giving a grade", async () => {
    const sheet = activityContentFixtures.sheet;

    const rows = sheet.fields.rows.map((row) =>
      "edit" in row && row.edit ? { ...row, edit: { ...row.edit, step: 300 } } : row,
    );

    const content = { ...sheet, fields: { ...sheet.fields, rows } };
    const lesson = buildLesson([activityStep({ content }), teachingStep("check")]);
    const adapters = buildAdapters(lesson);
    const first = renderLessonPlayer({ adapters, lesson });
    await button(/^Continue/u).click();
    const result = button(/^See result/u);

    await expect.element(result).toHaveAttribute("aria-disabled", "true");

    const add = button("Increase Savings");
    await add.click();
    await add.click();

    await expect.element(result).toHaveAttribute("aria-disabled", "true");
    expect(adapters.checkStep).not.toHaveBeenCalled();

    await button("Decrease Savings").click();
    await result.click();

    await expect.element(page.getByText("Savings after six months")).toBeVisible();
    expect(page.getByLabelText("Answer feedback").query()).toBeNull();

    expect(adapters.checkStep).toHaveBeenCalledOnce();

    await button(/^Continue/u).click();
    await button("Previous screen").click();
    await button("Try again").click();
    await button("Increase Leisure").click();
    await result.click();

    await expect.element(page.getByText("Savings after six months")).toBeVisible();

    first.unmount();
    localStorage.clear();
    const submitted = vi.mocked(adapters.checkStep).mock.calls.at(-1)?.[0];

    if (!submitted) {
      throw new Error("No allocation was submitted");
    }

    const checked = await vi.mocked(adapters.checkStep).mock.results.at(-1)?.value;

    if (checked?.status !== "checked") {
      throw new Error("No allocation result");
    }

    const saved = runAnswer({ ...submitted, isCorrect: false });

    renderLessonPlayer({
      adapters,
      lesson,
      resume: [{ ...saved, result: { ...saved.result, ...checked.result } }],
    });

    await expect.element(page.getByText("Savings after six months")).toBeVisible();

    expect(
      page.getByText("Savings after six months").element().nextElementSibling?.textContent,
    ).toBe("R$0");

    expect(submitted.retryRound).toBe(0);
  });

  it("keeps the resumed allocation when reviewing a previous result and continuing", async () => {
    const check = teachingStep("check");
    const sheet = activityStep({ content: activityContentFixtures.sheet });
    const lesson = buildLesson([check, sheet]);
    const resume = [runAnswer({ answer: { kind: "check", optionId: "likely" }, stepId: check.id })];

    const place: LessonPlaceInput["place"] = {
      atMap: false,
      draft: {
        answer: { inputs: [{ name: "savings", value: 100 }], kind: "inputs" },
        revision: 3,
        shown: 0,
        work: {},
      },
      examples: [],
      guesses: [],
      missing: [],
      round: 0,
      samples: [],
      stepId: sheet.id,
      view: "exercise",
    };

    const adapters = buildAdapters(lesson, {
      startLesson: async () => ({ ...startedRun({ answers: resume }), place }),
      updateLessonPlace,
    });

    renderLessonPlayer({ adapters, lesson, place, resume });

    await expect.element(page.getByText("R$200 left to allocate.")).toBeVisible();

    await button("Previous screen").click();
    await button("Previous screen").click();
    await button(/^Continue/u).click();

    await expect.element(page.getByText("R$200 left to allocate.")).toBeVisible();
  });

  it("reopens the same allocation without starting another visit on load", async () => {
    const step = activityStep({ content: activityContentFixtures.sheet });
    const lesson = buildLesson([step]);

    const first = renderLessonPlayer({
      adapters: buildAdapters(lesson, { updateLessonPlace: async () => null }),
      lesson,
    });

    await button(/^Continue/u).click();
    await button("Increase Savings").click();
    first.unmount();
    const adapters = buildAdapters(lesson, { updateLessonPlace });

    renderLessonPlayer({
      adapters,
      lesson,
      place: {
        atMap: false,
        examples: [],
        guesses: [],
        missing: [],
        round: 0,
        samples: [],
        stepId: step.id,
        view: "exercise",
      },
    });

    await expect.element(button("Decrease Savings")).toBeEnabled();
    expect(adapters.startLesson).not.toHaveBeenCalled();
  });

  it("shows a finished one to a learner stuck on the tool, without a verdict", async () => {
    const step = practiceStep("patternTester");
    const lesson = buildLesson([step]);
    const { result } = runAnswer({ isCorrect: false, stepId: step.id });

    const checkStep = vi.fn<ReturnType<typeof buildAdapters>["checkStep"]>(async () => ({
      result: { ...result, checked: false },
      status: "checked",
    }));

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await button(/^Continue/u).click();
    await button("Show solution").click();

    await expect.element(page.getByRole("heading", { name: "Solution" })).toBeVisible();
    expect(page.getByRole("region", { name: "Answer feedback" }).query()).toBeNull();

    expect(checkStep).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ answer: { answer: { kind: "revealed" }, kind: "activity" } }),
    );
  });
});

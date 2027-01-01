import { type LessonPlaceInput } from "@zoonk/core/lesson-player/lesson-place-contract";
import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import { activityContentSchema } from "@zoonk/core/library/activities/activity-templates";
import { activityContentFixtures, regionPractice } from "@zoonk/testing/fixtures/activity-contents";
import { samplePractice } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import {
  dragOnto,
  expectVerdict,
  focusOn,
  openExplain,
  press,
  pressOnSlider,
  sortCard,
} from "../_test-utils/activity-player";
import {
  buildAdapters,
  lessonPlace,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { chooseScreenOption } from "../_test-utils/screen-options";
import { shownText } from "../_test-utils/shown-text";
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
  const place = lessonPlace({ stepId: saved.stepId, view: "debrief" });
  const resume = [saved];

  const adapters = buildAdapters(lesson, {
    startLesson: async () => ({ ...startedRun({ answers: resume }), place }),
    updateLessonPlace,
  });

  renderLessonPlayer({ adapters, lesson, place, resume });
}

function savedSpeech(
  stepId: string,
  reading: Omit<Extract<ActivityReadings, { kind: "speak" }>, "kind">,
) {
  const { transcript } = reading;

  const saved = runAnswer({
    answer: { answer: { kind: "assignment", pairs: { transcript } }, kind: "activity" },
    isCorrect: false,
    stepId,
  });

  saved.result = { ...saved.result, checked: false, readings: { ...reading, kind: "speak" } };
  return saved;
}

describe("Hands-on practice", () => {
  it("resumes a sketch with undoable strokes and gates completion on the ink left", async () => {
    const step = activityStep({ content: activityContentFixtures.sketch });
    const lesson = buildLesson([step]);

    const place = lessonPlace({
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
      stepId: step.id,
      view: "exercise",
    });

    const adapters = buildAdapters(lesson, {
      startLesson: async () => ({ ...startedRun({ answers: [] }), place }),
      updateLessonPlace,
    });

    renderLessonPlayer({ adapters, lesson, place });

    await expect.element(button(/^See result/u)).not.toHaveAttribute("aria-disabled", "true");

    await button("Undo").click();

    await expect.element(button(/^See result/u)).toHaveAttribute("aria-disabled", "true");

    await button("Undo").click();

    await expect.element(button("Undo")).not.toBeInTheDocument();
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

    const saved = savedSpeech(step.id, { feedback, transcript });

    resumePractice(buildLesson([step, teachingStep("check")]), saved);

    await expect.element(page.getByText(feedback.explanation)).toBeVisible();

    await expect
      .element(page.getByRole("region", { name: "Answer feedback" }))
      .not.toBeInTheDocument();
  });

  it("keeps the first recording's result and moves on when a second one can't be checked", async () => {
    const step = activityStep({ content: activityContentFixtures.speak });
    const lesson = buildLesson([step, teachingStep("check")]);
    const transcript = "We could share a calendar.";
    const place = lessonPlace({ stepId: step.id, view: "debrief" });

    const saved = savedSpeech(step.id, { transcript });

    const adapters = buildAdapters(lesson, {
      checkStep: async () => ({
        result: { ...saved.result, practiceStatus: "deferred", readings: undefined },
        status: "checked",
      }),
      startLesson: async () => ({ ...startedRun({ answers: [saved] }), place }),
      updateLessonPlace,
    });

    renderLessonPlayer({ adapters, lesson, place, resume: [saved] });

    await button("Try again").click();

    await expect.element(page.getByText(transcript)).toBeVisible();

    await button(/^Continue/u).click();

    await expect.element(shownText(/What does the electron/u)).toBeVisible();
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
    await chooseScreenOption("I can’t talk now");

    await expect.element(shownText(/What does the electron/u)).toBeVisible();
    expect(microphone).not.toHaveBeenCalled();

    expect(checkStep).toHaveBeenLastCalledWith(
      expect.objectContaining({ practiceAction: "defer", recording: undefined, stepId: step.id }),
    );
  });

  it("accepts the current shown at 13 ohms even though the exact target is at 12", async () => {
    const content = activityContentSchema.parse({
      ...activityContentFixtures.formulaModel,
      check: {
        answer: 0.5,
        explanation: "Current falls as resistance rises.",
        inputs: [{ name: "R", value: 12 }],
        kind: "numeric",
        question: "Set the current.",
        tolerance: { kind: "absolute", value: 0 },
        unit: "A",
      },
      fields: {
        outputs: [{ formula: "6/R", id: "i", label: "Current", unit: "A" }],
        variables: [{ initial: 14, label: "Resistance", max: 30, min: 10, name: "R", step: 1 }],
      },
      practice: samplePractice,
    });

    renderLessonPlayer({ lesson: buildLesson([activityStep({ content })]) });
    await pressOnSlider("Resistance", "ArrowLeft", 1);

    await expect
      .element(page.getByRole("slider", { name: "Resistance" }))
      .toHaveAttribute("aria-valuenow", "13");

    await expect.element(page.getByText("0.5 A", { exact: true }).first()).toBeVisible();

    await button(/^Check/u).click();
    await expectVerdict("Correct!");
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
      practice: samplePractice,
      prompt: "Measure the exposed strip",
      template: "formulaModel" as const,
    };

    renderLessonPlayer({ lesson: buildLesson([activityStep({ content })]) });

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

  it("offers a tiny district by position and accessible name before checking, keeps a partial map ungraded and goes on from a miss", async () => {
    const content = {
      ...regionPractice,
      fields: {
        baseMapId: "brazil-states",
        places: [],
        target: { count: 2, ids: ["BR-SP", "BR-MG"] },
      },
      prompt: "Mark São Paulo and Minas Gerais.",
    };

    renderLessonPlayer({ lesson: buildLesson([activityStep({ content })]) });
    const first = page.getByRole("combobox", { name: "Your answer 1/2" });
    const second = page.getByRole("combobox", { name: "Your answer 2/2" });

    await expect.element(first).not.toHaveTextContent("São Paulo");
    await expect.element(first).not.toHaveTextContent("Minas Gerais");

    const district = first.getByRole("option", { name: /, Federal District$/u });

    await expect
      .element(district)
      .toHaveAccessibleName(`${district.element().textContent}, Federal District`);

    await first.selectOptions("BR-DF");

    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");

    await second.selectOptions("BR-SP");
    await button(/^Check/u).click();

    await expect.element(page.getByRole("region", { name: "What happened" })).toBeVisible();

    await button(/^Try again/u).click();
    await first.selectOptions("BR-MG");
    await button(/^Check/u).click();
    await expectVerdict("Correct!");
  });

  it("keeps the learner’s writing and retries a lost revision under one attempt", async () => {
    const content = activityContentFixtures.shortWriting;
    const lesson = buildLesson([activityStep({ content }), teachingStep("check")]);
    const adapters = buildAdapters(lesson);
    renderLessonPlayer({ adapters, lesson });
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

  it("resumes unfinished sorting from the last sync on another device", async () => {
    const content = {
      ...activityContentFixtures.categorize,
      fields: {
        ...activityContentFixtures.categorize.fields,
        excerpt: "| Before | After |\n| --- | --- |\n| Ice | Liquid water |",
      },
      practice: samplePractice,
    };

    const lesson = buildLesson([activityStep({ content })]);
    const update = vi.fn(async (_input: LessonPlaceInput) => updateLessonPlace());
    const adapters = buildAdapters(lesson, { updateLessonPlace: update });
    const first = renderLessonPlayer({ adapters, lesson });
    await button(/^Start/u).click();

    await expect.element(page.getByRole("cell", { name: "Liquid water" })).toBeVisible();

    await sortCard({ group: "Same substance", item: "Melting ice" });
    first.unmount();
    localStorage.clear();
    renderLessonPlayer({ adapters, lesson, place: update.mock.lastCall?.[0].place });

    await expect.element(page.getByText("1 of 3 sorted", { exact: true })).toBeVisible();

    await expect.element(button(/^Check/u)).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the resumed draft when reviewing a previous result and continuing", async () => {
    const check = teachingStep("check");
    const writing = activityStep({ content: activityContentFixtures.shortWriting });
    const lesson = buildLesson([check, writing]);
    const resume = [runAnswer({ answer: { kind: "check", optionId: "likely" }, stepId: check.id })];
    const message = "Sam, could you";

    const place = lessonPlace({
      draft: {
        answer: { kind: "assignment", pairs: { message } },
        revision: 3,
        shown: 0,
        work: {},
      },
      stepId: writing.id,
      view: "exercise",
    });

    const adapters = buildAdapters(lesson, {
      startLesson: async () => ({ ...startedRun({ answers: resume }), place }),
      updateLessonPlace,
    });

    renderLessonPlayer({ adapters, lesson, place, resume });
    const field = page.getByRole("textbox", { name: "Team message" });

    await expect.element(field).toHaveValue(message);

    await button("Previous screen").click();
    await button(/^Continue/u).click();

    await expect.element(field).toHaveValue(message);
  });

  it("reopens the same work and the hint asked for after a miss, without starting another visit on load", async () => {
    const content = { ...activityContentFixtures.formulaModel, practice: samplePractice };
    const step = activityStep({ content });
    const lesson = buildLesson([step]);
    const cue = page.getByText("Start with the part you know.");
    const slider = page.getByRole("slider").first();

    const first = renderLessonPlayer({
      adapters: buildAdapters(lesson, { updateLessonPlace: async () => null }),
      lesson,
    });

    await expect.element(slider).toBeVisible();
    expect(button("Hint").query()).toBeNull();

    await focusOn(slider);
    await press("Home");
    await button(/^Check/u).click();
    await button("Try again").click();
    await button("Hint").click();

    await expect.element(cue).toBeVisible();

    const work = slider.element().getAttribute("aria-valuenow");
    first.unmount();
    const adapters = buildAdapters(lesson, { updateLessonPlace });

    renderLessonPlayer({
      adapters,
      lesson,
      place: lessonPlace({ stepId: step.id, view: "exercise" }),
    });

    await expect.element(cue).toBeVisible();
    await expect.element(slider).toHaveAttribute("aria-valuenow", String(work));
    expect(adapters.startLesson).not.toHaveBeenCalled();
  });

  it("shows the first authored hint after active time without a new best try", async () => {
    await page.viewport(390, 650);

    const content = { ...activityContentFixtures.formulaModel, practice: samplePractice };
    vi.useFakeTimers({ shouldAdvanceTime: true });

    try {
      renderLessonPlayer({ lesson: buildLesson([activityStep({ content })]) });
      const cue = page.getByText("Start with the part you know.");
      const slider = page.getByRole("slider", { name: "Rate per year" });
      await vi.advanceTimersByTimeAsync(60_000);
      await pressOnSlider("Rate per year", "ArrowRight", 1);
      await vi.advanceTimersByTimeAsync(60_000);
      await pressOnSlider("Rate per year", "ArrowLeft", 1);

      expect(cue.query()).toBeNull();

      const { top } = slider.element().getBoundingClientRect();
      await vi.advanceTimersByTimeAsync(31_000);

      await expect.element(cue).toBeVisible();

      await vi.advanceTimersByTimeAsync(1000);

      expect(slider.element().getBoundingClientRect().top).toBe(top);
    } finally {
      vi.useRealTimers();
    }
  });
});

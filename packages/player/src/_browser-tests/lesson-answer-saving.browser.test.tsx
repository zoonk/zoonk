import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { type Mock, afterEach, assert, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { press } from "../_test-utils/activity-player";
import { RIGHT_OPTION, WRONG_OPTION, answer } from "../_test-utils/check-answers";
import { TestIntl } from "../_test-utils/render";
import {
  LEARNER_ID,
  acceptedAnswerCheck,
  buildAdapters,
  lessonPlace,
  lessonPlayerElement,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { LESSON_PRIMARY_ID } from "../lesson/_utils/lesson-focus";
import { type UnsentAnswer, keepUnsentAnswer } from "../lesson/_utils/unsent-answers";
import {
  type LessonCheckOutcome,
  type LessonPlayerAdapters,
  type LessonRunAnswers,
  type LessonStartOutcome,
} from "../lesson/lesson-player-types";
import { CHECK_BOUNDS } from "../lesson/use-step-grading";
import { getPreviewEntry } from "../preview/preview-catalog";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep, languageStep, teachingStep } from "../preview/preview-steps";

const NOT_SAVED = "Not saved yet";
const EXPLANATION = "A cloud, not a little ball";
const QUESTION = 'What does the electron "cloud" show?';

function notSaved() {
  return page.getByRole("button", { name: NOT_SAVED });
}

function stepIdsOf(lesson: PlayableLibraryLesson, kind: string): string[] {
  return lesson.steps.filter((step) => step.kind === kind).map((step) => step.id);
}

/** Like the real server, it records a resent attempt once and reports saved answers when a run starts. */
function fakeServer(lesson: PlayableLibraryLesson) {
  const saved = buildAdapters(lesson).checkStep;
  const answers = new Map<string, LessonRunAnswers[number]>();

  const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>(async (input) => {
    const outcome = await saved(input);

    if (outcome.status === "checked" && !answers.has(input.attemptId)) {
      answers.set(input.attemptId, {
        answer: input.answer,
        answeredAt: new Date().toISOString(),
        isCorrect: outcome.result.isCorrect,
        result: { ...outcome.result, answerText: null },
        stepId: input.stepId,
      });
    }

    return outcome;
  });

  const runId = crypto.randomUUID();

  const startLesson = vi.fn<LessonPlayerAdapters["startLesson"]>(() =>
    Promise.resolve(startedRun({ answers: [...answers.values()], runId })),
  );

  return { checkStep, startLesson };
}

function unsentKeys(): string[] {
  return Object.keys(localStorage).filter((key) => key.startsWith("lesson-unsent:"));
}

function keepOnDevice({
  isCorrect,
  lesson,
  stepId = "",
}: {
  isCorrect: boolean;
  lesson: PlayableLibraryLesson;
  stepId?: string;
}) {
  const kept = {
    answer: { kind: "check" as const, optionId: isCorrect ? "likely" : "path" },
    answeredAt: new Date().toISOString(),
    attemptId: crypto.randomUUID(),
    durationMs: 3000,
    isCorrect,
    runId: crypto.randomUUID(),
    stepId,
    usedHelp: false,
  };

  keepUnsentAnswer({ answer: kept, learnerId: LEARNER_ID, lessonId: lesson.id });
  return kept;
}

function sentOptions(checkStep: Mock<LessonPlayerAdapters["checkStep"]>) {
  return checkStep.mock.calls.map(([input]) =>
    input.answer.kind === "check" ? input.answer.optionId : null,
  );
}

describe("saving answers", () => {
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("does not request speech when an offline answer reopens the lesson on a conversation", async () => {
    const check = teachingStep("check");
    const reply = getPreviewEntry("language-reply");
    assert(reply);
    const lesson = buildLesson([check, reply.screen("answering")], reply.lesson);
    const voice = vi.fn(async () => ({ limit: null, status: "failed" as const }));
    keepOnDevice({ isCorrect: true, lesson, stepId: check.id });

    renderLessonPlayer({ lesson, voice });

    await expect.element(page.getByRole("log")).toBeVisible();
    expect(voice).not.toHaveBeenCalled();
  });

  it("asks for dates before Finish when only this device has an earlier timeline order", async () => {
    const first = languageStep("fillBlank");
    const timeline = activityStep({ content: activityContentFixtures.timeline });
    const lesson = buildLesson([first, timeline]);

    const saved = [
      runAnswer({ answer: { kind: "fillBlank", userAnswers: ["cloud"] }, stepId: first.id }),
    ];

    const run = startedRun({ answers: saved });
    const attemptId = crypto.randomUUID();

    keepUnsentAnswer({
      answer: {
        answer: { answer: { ids: ["cleo", "moon"], kind: "order" }, kind: "activity" },
        answeredAt: new Date().toISOString(),
        attemptId,
        durationMs: 3000,
        isCorrect: true,
        runId: run.runId,
        stepId: timeline.id,
        usedHelp: false,
      },
      learnerId: LEARNER_ID,
      lessonId: lesson.id,
    });

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValueOnce({ status: "failed" })
      .mockResolvedValueOnce({ status: "refused" })
      .mockImplementation(buildAdapters(lesson).checkStep);

    const adapters = buildAdapters(lesson, { checkStep, startLesson: async () => run });
    renderLessonPlayer({ adapters, lesson, resume: saved });

    await expect.element(page.getByRole("button", { name: "Finish" })).not.toBeInTheDocument();

    await page.getByRole("main", { name: "Lesson content" }).click();

    await expect.element(notSaved()).toBeVisible();

    globalThis.dispatchEvent(new Event("online"));

    await expect.poll(unsentKeys).toStrictEqual([]);

    await page.getByRole("button", { name: "Place Moon landing on the timeline" }).click();
    await press("End");
    await page.getByRole("button", { name: "Place Cleopatra rules Egypt on the timeline" }).click();
    await press("ArrowDown", 9);
    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

    expect(checkStep.mock.calls.map(([input]) => input.attemptId)).toStrictEqual([
      attemptId,
      attemptId,
      expect.not.stringMatching(attemptId),
    ]);

    expect(checkStep.mock.calls.at(-1)?.[0]).toMatchObject({
      answer: {
        answer: {
          kind: "timeline",
          placements: [
            { id: "moon", year: 2000 },
            { id: "cleo", year: -50 },
          ],
        },
      },
      stepId: timeline.id,
    });

    expect(adapters.completeLesson).toHaveBeenCalledOnce();
    expect(unsentKeys()).toStrictEqual([]);
  });

  it("saves a screen's answers in the order they were given", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const saved = buildAdapters(lesson).checkStep;
    const slow = Promise.withResolvers<null>();

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockImplementationOnce(async (input) => {
        await slow.promise;
        return saved(input);
      })
      .mockImplementation(saved);

    const adapters = buildAdapters(lesson, { checkStep });
    renderLessonPlayer({ adapters, lesson });

    await answer(WRONG_OPTION, "Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();
    await answer(RIGHT_OPTION, "Correct!");

    expect(checkStep).toHaveBeenCalledOnce();

    slow.resolve(null);

    await expect.poll(() => checkStep.mock.calls.length).toBe(2);

    expect(sentOptions(checkStep)).toStrictEqual(["path", "likely"]);

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
  });

  it("saves a held miss before its retry when the device clock goes back between them", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    const lesson = buildLesson([teachingStep("check")]);
    const saved = buildAdapters(lesson).checkStep;

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValueOnce({ status: "failed" })
      .mockResolvedValueOnce({ status: "failed" })
      .mockResolvedValueOnce({ status: "failed" })
      .mockResolvedValueOnce({ status: "failed" })
      .mockImplementation(saved);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await answer(WRONG_OPTION, "Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.poll(() => checkStep.mock.calls.length).toBe(2);

    vi.setSystemTime(Date.now() - 60_000);
    await answer(RIGHT_OPTION, "Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

    expect(sentOptions(checkStep).slice(-2)).toStrictEqual(["path", "likely"]);
  });

  it("sends a screen's save that didn't get through again before the screen's next answer", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const saved = buildAdapters(lesson).checkStep;

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValueOnce({ status: "failed" })
      .mockImplementation(saved);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await answer(WRONG_OPTION, "Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();
    await answer(RIGHT_OPTION, "Correct!");

    await expect.poll(() => checkStep.mock.calls.length).toBe(3);

    const sent = checkStep.mock.calls.map(([input]) => ({
      attemptId: input.attemptId,
      option: input.answer.kind === "check" ? input.answer.optionId : null,
    }));

    expect(sent.map((save) => save.option)).toStrictEqual(["path", "path", "likely"]);
    expect(sent[1]?.attemptId).toBe(sent[0]?.attemptId);
    expect(sent[2]?.attemptId).not.toBe(sent[0]?.attemptId);

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    expect(checkStep).toHaveBeenCalledTimes(3);
  });

  it("finishes only once a grade the screen stopped waiting for has settled", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    const lesson = buildLesson([teachingStep("typedAnswer"), teachingStep("summary")]);
    const late = Promise.withResolvers<LessonCheckOutcome>();

    const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>().mockReturnValueOnce(late.promise);

    const adapters = buildAdapters(lesson, { checkStep });
    renderLessonPlayer({ adapters, lesson });

    await page
      .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
      .fill("Because it's probably around there");

    await page.getByRole("button", { name: /^Check/u }).click();
    await vi.advanceTimersByTimeAsync(CHECK_BOUNDS.timeoutMs.typed + 1000);

    await expect
      .element(page.getByText("We couldn’t check your answer this time. Try again."))
      .toBeVisible();

    await page.getByRole("button", { name: "I don’t know yet" }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await vi.advanceTimersByTimeAsync(1000);

    expect(adapters.completeLesson).not.toHaveBeenCalled();

    late.resolve({ status: "refused" });

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
    expect(adapters.completeLesson).toHaveBeenCalledOnce();
  });

  it("says answers aren't saved yet until the connection comes back and they go through", async () => {
    const lesson = buildLesson([teachingStep("check"), teachingStep("explanation")]);
    const saved = buildAdapters(lesson).checkStep;
    const connection = { online: false };

    const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>((input) =>
      connection.online ? saved(input) : Promise.resolve({ status: "failed" }),
    );

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await answer(RIGHT_OPTION, "Correct!");

    await expect.element(notSaved()).toBeVisible();

    await expect
      .element(page.getByRole("status").filter({ hasText: NOT_SAVED }))
      .toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: EXPLANATION })).toBeVisible();
    await expect.poll(() => checkStep.mock.calls.length).toBe(2);
    await expect.element(notSaved()).toBeVisible();

    await notSaved().click();

    await expect
      .element(
        page.getByText(
          "Some answers aren’t saved yet. We’ll keep trying while this lesson is open.",
        ),
      )
      .toBeVisible();

    connection.online = true;
    globalThis.dispatchEvent(new Event("online"));

    await expect.element(notSaved()).not.toBeInTheDocument();
    expect(new Set(checkStep.mock.calls.map(([input]) => input.attemptId)).size).toBe(1);
    expect(unsentKeys()).toStrictEqual([]);
  });

  it.each([
    ["the tab shows again", () => document.dispatchEvent(new Event("visibilitychange"))],
    ["the learner moves on", () => page.getByRole("button", { name: /^Continue/u }).click()],
  ])("sends an answer that didn't get through again when %s", async (_, trigger) => {
    const lesson = buildLesson([
      teachingStep("check"),
      teachingStep("explanation"),
      teachingStep("explanation"),
    ]);

    const saved = buildAdapters(lesson).checkStep;

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValueOnce({ status: "failed" })
      .mockResolvedValueOnce({ status: "failed" })
      .mockImplementation(saved);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await answer(RIGHT_OPTION, "Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.poll(() => checkStep.mock.calls.length).toBe(2);
    await expect.element(notSaved()).toBeVisible();

    await trigger();

    await expect.element(notSaved()).not.toBeInTheDocument();
    expect(checkStep).toHaveBeenCalledTimes(3);
    expect(new Set(checkStep.mock.calls.map(([input]) => input.attemptId)).size).toBe(1);
  });

  it("sends an earlier screen's answer again once another answer gets through", async () => {
    const lesson = buildLesson([
      teachingStep("check"),
      teachingStep("explanation"),
      teachingStep("check"),
    ]);

    const [first, second] = stepIdsOf(lesson, "check");
    const saved = buildAdapters(lesson).checkStep;
    const connection = { online: false };

    const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>((input) =>
      connection.online ? saved(input) : Promise.resolve({ status: "failed" }),
    );

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await answer(WRONG_OPTION, "Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(notSaved()).toBeVisible();

    connection.online = true;
    await answer(RIGHT_OPTION, "Correct!");

    await expect.element(notSaved()).not.toBeInTheDocument();

    const [missed] = checkStep.mock.calls.map(([input]) => input);
    const sent = checkStep.mock.calls.slice(-2).map(([input]) => input.stepId);

    expect(sent).toStrictEqual([second, first]);
    expect(checkStep.mock.calls.at(-1)?.[0].attemptId).toBe(missed?.attemptId);
  });

  it("opens again after an answer cut off by leaving, and sends it before the run starts", async () => {
    const lesson = buildLesson([
      teachingStep("check"),
      teachingStep("explanation"),
      teachingStep("check"),
    ]);

    const server = fakeServer(lesson);

    const cutOff = vi.fn<LessonPlayerAdapters["checkStep"]>(
      () => Promise.withResolvers<LessonCheckOutcome>().promise,
    );

    const left = renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: cutOff, startLesson: server.startLesson }),
      lesson,
    });

    await answer(WRONG_OPTION, "Not quite");

    await expect.poll(() => cutOff.mock.calls.length).toBe(1);

    left.unmount();
    server.startLesson.mockClear();

    renderLessonPlayer({ adapters: buildAdapters(lesson, server), lesson });

    await expect.element(page.getByRole("heading", { name: EXPLANATION })).toBeVisible();
    expect(server.startLesson).not.toHaveBeenCalled();

    await page.getByRole("heading", { name: EXPLANATION }).click();

    await expect.poll(() => server.startLesson.mock.calls.length).toBe(1);

    expect(server.checkStep.mock.invocationCallOrder[0]).toBeLessThan(
      server.startLesson.mock.invocationCallOrder[0] ?? 0,
    );

    expect(server.checkStep.mock.calls[0]?.[0]).toStrictEqual(cutOff.mock.calls[0]?.[0]);
    expect(unsentKeys()).toStrictEqual([]);

    await page.getByRole("button", { name: /^Continue/u }).click();
    await answer(RIGHT_OPTION, "Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: QUESTION })).toBeVisible();
    await expect.element(page.getByRole("radio", { name: WRONG_OPTION })).not.toBeChecked();
  });

  it("brings back what a visitor did before a start that failed, for the guest they become only", async () => {
    const lesson = buildLesson([
      teachingStep("hook"),
      teachingStep("check"),
      teachingStep("explanation"),
      teachingStep("check"),
    ]);

    const [first] = stepIdsOf(lesson, "check");
    const failing = Promise.withResolvers<{ reason: "failed" }>();
    const updateLessonPlace = vi.fn(async () => ({ status: "updated" as const }));

    const offline = buildAdapters(lesson, {
      startLesson: () => failing.promise,
      updateLessonPlace,
    });

    const visitor = { learnerId: null };
    const left = renderLessonPlayer({ adapters: offline, lesson, viewer: visitor });

    await page.getByRole("radio", { exact: true, name: "No" }).click();
    await page.getByRole("button", { name: /^See answer/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await answer(RIGHT_OPTION, "Correct!");
    failing.resolve({ reason: "failed" });

    await expect.element(page.getByRole("button", { name: /^Try again/u })).toBeVisible();

    left.unmount();

    const someoneElse = renderLessonPlayer({ lesson, viewer: { learnerId: "someone-else" } });

    await expect.element(page.getByRole("radio", { exact: true, name: "No" })).toBeVisible();

    someoneElse.unmount();

    const run = startedRun({ learnerId: "guest" });
    const adapters = buildAdapters(lesson, { startLesson: async () => run, updateLessonPlace });
    renderLessonPlayer({ adapters, lesson, viewer: { isGuest: true, learnerId: "guest" } });

    await expect.element(page.getByRole("heading", { name: EXPLANATION })).toBeVisible();
    expect(adapters.checkStep).not.toHaveBeenCalled();

    await page.getByRole("heading", { name: EXPLANATION }).click();

    await expect.poll(() => unsentKeys()).toStrictEqual([]);

    expect(adapters.checkStep).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ answeredAt: expect.any(String), runId: run.runId, stepId: first }),
    );

    expect(updateLessonPlace).toHaveBeenCalledWith({
      place: expect.objectContaining({ guesses: [expect.objectContaining({ optionId: "no" })] }),
      runId: run.runId,
    });

    await expect.element(page.getByRole("heading", { name: EXPLANATION })).toBeVisible();
  });

  it("saves an answer given before a start that failed once trying again starts the lesson", async () => {
    const lesson = buildLesson([teachingStep("check"), teachingStep("explanation")]);
    const failing = Promise.withResolvers<LessonStartOutcome>();

    const startLesson = vi
      .fn<LessonPlayerAdapters["startLesson"]>()
      .mockReturnValueOnce(failing.promise)
      .mockImplementation(async () => startedRun());

    const adapters = buildAdapters(lesson, { startLesson });
    renderLessonPlayer({ adapters, lesson });

    await answer(RIGHT_OPTION, "Correct!");
    failing.resolve({ reason: "failed" });
    await page.getByRole("button", { name: /^Try again/u }).click();

    await expect.poll(() => vi.mocked(adapters.checkStep).mock.calls.length).toBe(1);
    await expect.poll(() => unsentKeys()).toStrictEqual([]);
  });

  it.each([
    ["a link", false],
    ["a tap on Today", true],
  ])("brings back a typed answer never graded, opened from %s", async (_, fromToday) => {
    const typed = "Because it's probably around there";
    const writing = teachingStep("typedAnswer");
    const step = { ...writing, content: { ...writing.content, acceptedAnswers: [typed] } };
    const lesson = buildLesson([teachingStep("explanation"), step, teachingStep("summary")]);
    const checkStep = acceptedAnswerCheck(step);
    const field = page.getByRole("textbox", { name: /why is the electron drawn as a cloud/u });

    const updateLessonPlace = vi.fn(async () => ({ status: "updated" as const }));
    const failing = Promise.withResolvers<{ reason: "failed" }>();

    const offline = buildAdapters(lesson, {
      startLesson: (_input, options) => {
        options?.onGuest?.("guest");
        return failing.promise;
      },
      updateLessonPlace,
    });

    const visitor = { learnerId: null };
    const left = renderLessonPlayer({ adapters: offline, lesson, viewer: visitor });

    await page.getByRole("button", { name: /^Continue/u }).click();
    await field.fill(typed);
    await page.getByRole("button", { name: /^Check/u }).click();
    failing.resolve({ reason: "failed" });

    await expect.element(page.getByRole("button", { name: /^Try again/u })).toBeVisible();

    left.unmount();

    const account = { guestIds: ["guest"], learnerId: "account" };
    const run = startedRun({ isGuest: false, learnerId: "account" });

    const adapters = buildAdapters(lesson, {
      checkStep,
      startLesson: vi.fn(async () => run),
      updateLessonPlace,
    });

    const taps = [fromToday];

    renderLessonPlayer({
      adapters,
      lesson,
      takeNavigationStart: () => taps.pop() ?? false,
      viewer: account,
    });

    await expect.element(field).toHaveValue(typed);

    await expect
      .poll(() => vi.mocked(adapters.startLesson).mock.calls.length)
      .toBe(fromToday ? 1 : 0);

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.poll(() => vi.mocked(checkStep).mock.calls.length).toBe(1);
    await expect.poll(() => unsentKeys()).toStrictEqual([]);
  });

  it("never sends an answer without a run to a lesson written again, or to another account's run", async () => {
    const lesson = buildLesson([teachingStep("check"), teachingStep("explanation")]);
    const [stepId = ""] = stepIdsOf(lesson, "check");

    const keep = (changes: Partial<UnsentAnswer>) => {
      const kept = { ...keepOnDevice({ isCorrect: true, lesson, stepId }), runId: null };
      const changed = { ...kept, ...changes };
      keepUnsentAnswer({ answer: changed, learnerId: LEARNER_ID, lessonId: lesson.id });
      return changed.attemptId;
    };

    keep({ stepId: crypto.randomUUID() });
    keep({ isCorrect: false });

    const place = lessonPlace({ stepId: crypto.randomUUID() });

    localStorage.setItem(
      `lesson-place:${LEARNER_ID}:${lesson.id}:earlier-visit`,
      JSON.stringify({ input: { place }, keptAt: Date.now() }),
    );

    const updateLessonPlace = vi.fn(async () => ({ status: "updated" as const }));
    const written = buildAdapters(lesson, { updateLessonPlace });
    const fresh = renderLessonPlayer({ adapters: written, lesson });

    await expect.element(page.getByRole("radio", { name: RIGHT_OPTION })).not.toBeChecked();
    expect(unsentKeys()).toStrictEqual([]);

    await answer(RIGHT_OPTION, "Correct!");

    await expect.poll(() => vi.mocked(written.checkStep).mock.calls.length).toBe(1);

    expect(updateLessonPlace).not.toHaveBeenCalled();

    fresh.unmount();

    const theirs = startedRun({ isGuest: false, learnerId: "someone-else" });
    const switched = buildAdapters(lesson, { startLesson: vi.fn(async () => theirs) });
    const visitor = renderLessonPlayer({ adapters: switched, lesson, viewer: { learnerId: null } });

    await answer(RIGHT_OPTION, "Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: EXPLANATION })).toBeVisible();
    expect(switched.checkStep).not.toHaveBeenCalled();

    visitor.unmount();
    localStorage.clear();

    const attemptId = keep({});
    vi.mocked(switched.startLesson).mockClear();
    renderLessonPlayer({ adapters: switched, lesson });

    await page.getByRole("heading", { name: EXPLANATION }).click();

    await expect.poll(() => vi.mocked(switched.startLesson).mock.calls.length).toBe(1);

    await page.getByRole("button", { name: /^Continue/u }).click();

    expect(switched.checkStep).not.toHaveBeenCalled();
    expect(unsentKeys()).toStrictEqual([`lesson-unsent:${LEARNER_ID}:${lesson.id}:${attemptId}`]);
  });

  it("keeps an answer the server turned away for an ended session, for that learner only", async () => {
    const lesson = buildLesson([
      teachingStep("check"),
      teachingStep("explanation"),
      teachingStep("check"),
    ]);

    const sessionEnded = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValue({ status: "failed" });

    const ended = renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: sessionEnded }),
      lesson,
    });

    await answer(RIGHT_OPTION, "Correct!");

    await expect.element(notSaved()).toBeVisible();

    ended.unmount();

    const someoneElse = buildAdapters(lesson);

    const other = renderLessonPlayer({
      adapters: someoneElse,
      lesson,
      viewer: { learnerId: "someone-else" },
    });

    await expect.element(page.getByRole("radio", { name: RIGHT_OPTION })).toBeVisible();
    expect(someoneElse.checkStep).not.toHaveBeenCalled();

    other.unmount();

    const server = fakeServer(lesson);
    const runId = sessionEnded.mock.calls[0]?.[0].runId ?? "";
    const unrelated = keepOnDevice({ isCorrect: false, lesson, stepId: lesson.steps[0]?.id });

    renderLessonPlayer({
      adapters: buildAdapters(lesson, server),
      lesson,
      viewer: { guestRuns: [{ guestId: LEARNER_ID, runId }], learnerId: "linked-account" },
    });

    await expect.element(page.getByRole("heading", { name: EXPLANATION })).toBeVisible();

    await page.getByRole("heading", { name: EXPLANATION }).click();

    await expect.poll(() => server.checkStep.mock.calls.length).toBe(1);

    expect(unsentKeys()).toStrictEqual([
      `lesson-unsent:${LEARNER_ID}:${lesson.id}:${unrelated.attemptId}`,
    ]);

    expect(server.checkStep.mock.calls[0]?.[0].attemptId).toBe(
      sessionEnded.mock.calls[0]?.[0].attemptId,
    );
  });

  it("keeps a linked guest answer when the account's saved place comes back online", async () => {
    const check = teachingStep("check");
    const lesson = buildLesson([check, teachingStep("explanation"), teachingStep("summary")]);
    const learnerId = "linked-account";
    const offline = vi.fn().mockResolvedValue(null);
    const resume = [runAnswer({ answer: { kind: "check", optionId: "likely" }, stepId: check.id })];

    const first = renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        startLesson: async () => startedRun({ answers: resume, learnerId }),
        updateLessonPlace: offline,
      }),
      lesson,
      resume,
      viewer: { learnerId },
    });

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.poll(() => offline.mock.calls.length).toBe(1);

    first.unmount();

    const { runId } = keepOnDevice({ isCorrect: true, lesson, stepId: check.id });

    const updateLessonPlace = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ status: "updated" });

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { updateLessonPlace }),
      lesson,
      viewer: { guestRuns: [{ guestId: LEARNER_ID, runId }], learnerId },
    });

    await expect.element(page.getByRole("heading", { name: EXPLANATION })).toBeVisible();
    expect(updateLessonPlace).toHaveBeenCalledOnce();

    globalThis.dispatchEvent(new Event("online"));

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
  });

  it("distinguishes a refused verdict from pending work without retrying it", async () => {
    const lesson = buildLesson([teachingStep("check"), teachingStep("explanation")]);

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValue({ status: "refused" });

    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });
    await answer(RIGHT_OPTION, "Correct!");

    await expect
      .element(
        page.getByText("An answer wasn’t saved. This question comes back at the end of the lesson"),
      )
      .toBeVisible();

    globalThis.dispatchEvent(new Event("online"));
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText(/An answer wasn’t saved/u)).not.toBeInTheDocument();
    expect(checkStep).toHaveBeenCalledOnce();
    expect(unsentKeys()).toStrictEqual([]);
  });

  it("goes back to an answer the server refused when it was sent again, as the lesson ends", async () => {
    const lesson = buildLesson([teachingStep("check"), teachingStep("explanation")]);
    const finished = buildAdapters(lesson).completeLesson;

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValueOnce({ status: "failed" })
      .mockResolvedValueOnce({ status: "refused" })
      .mockImplementation(buildAdapters(lesson).checkStep);

    const completeLesson = vi
      .fn<LessonPlayerAdapters["completeLesson"]>()
      .mockResolvedValueOnce({ status: "incomplete" })
      .mockImplementation(finished);

    const runId = crypto.randomUUID();
    const startLesson = vi.fn(() => Promise.resolve(startedRun({ runId })));

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep, completeLesson, startLesson }),
      lesson,
    });

    await answer(RIGHT_OPTION, "Correct!");

    await expect.element(notSaved()).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(notSaved()).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(
        page.getByText("Your answer here didn’t save. Answer it again to finish the lesson."),
      )
      .toBeVisible();

    await expect.element(page.getByRole("radio", { name: RIGHT_OPTION })).not.toBeChecked();
    expect(unsentKeys()).toStrictEqual([]);
  });

  it("keeps a retry on the device while the screen's earlier miss still can't be saved", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const server = fakeServer(lesson);

    const offline = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValue({ status: "failed" });

    const left = renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: offline, startLesson: server.startLesson }),
      lesson,
    });

    await answer(WRONG_OPTION, "Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();
    await answer(RIGHT_OPTION, "Correct!");

    await expect.poll(() => offline.mock.calls.length).toBe(3);

    left.unmount();

    renderLessonPlayer({ adapters: buildAdapters(lesson, server), lesson });
    await page.getByRole("main", { name: "Lesson content" }).click();

    await expect.poll(() => unsentKeys()).toStrictEqual([]);
    expect(sentOptions(server.checkStep)).toStrictEqual(["path", "likely"]);

    expect(server.checkStep.mock.calls[0]?.[0].attemptId).toBe(
      offline.mock.calls[0]?.[0].attemptId,
    );
  });

  it("sends another open tab's answer that didn't get through before the lesson ends", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    const server = fakeServer(lesson);

    const offline = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValue({ status: "failed" });

    const stuck = renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: offline, startLesson: server.startLesson }),
      lesson,
    });

    const completeLesson = vi.fn(buildAdapters(lesson).completeLesson);

    const other = renderLessonPlayer({
      adapters: buildAdapters(lesson, { ...server, completeLesson }),
      lesson,
    });

    stuck.container.dataset.testid = "stuck-tab";
    other.container.dataset.testid = "other-tab";
    const stuckTab = page.getByTestId("stuck-tab");
    const otherTab = page.getByTestId("other-tab");

    await answer(WRONG_OPTION, "Not quite", stuckTab);

    await expect.element(stuckTab.getByRole("button", { name: NOT_SAVED })).toBeVisible();

    await answer(RIGHT_OPTION, "Correct!", otherTab);
    await otherTab.getByRole("button", { name: /^Continue/u }).click();

    await expect.poll(() => completeLesson.mock.calls.length).toBe(1);

    expect(server.checkStep.mock.calls.at(-1)?.[0].attemptId).toBe(
      offline.mock.calls[0]?.[0].attemptId,
    );

    expect(server.checkStep.mock.invocationCallOrder.at(-1)).toBeLessThan(
      completeLesson.mock.invocationCallOrder[0] ?? 0,
    );

    expect(unsentKeys()).toStrictEqual([]);
  });

  it("places a learner who taps while the page loads where the kept answers lead", async () => {
    const lesson = buildLesson([
      teachingStep("hook"),
      teachingStep("check"),
      {
        ...teachingStep("explanation"),
        content: { text: "Denser means more likely.", title: "Reading it" },
      },
      teachingStep("check"),
    ]);

    const [first] = stepIdsOf(lesson, "check");
    keepOnDevice({ isCorrect: true, lesson, stepId: first });

    const server = fakeServer(lesson);
    const adapters = buildAdapters(lesson, server);

    const player = <TestIntl>{lessonPlayerElement({ adapters, lesson })}</TestIntl>;

    const container = document.createElement("div");
    container.innerHTML = renderToString(player);
    document.body.append(container);

    const seeAnswer = container.querySelector<HTMLButtonElement>(`#${LESSON_PRIMARY_ID}`);

    expect(seeAnswer?.textContent).toMatch(/^See answer/u);

    const root = hydrateRoot(container, player);
    seeAnswer?.click();

    await expect.element(page.getByRole("heading", { name: "Reading it" })).toBeVisible();
    await expect.poll(() => server.startLesson.mock.calls.length).toBe(1);
    await expect.element(page.getByRole("heading", { name: "Reading it" })).toBeVisible();
    expect(server.checkStep).toHaveBeenCalledOnce();

    root.unmount();
    container.remove();
  });
});

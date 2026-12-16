import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { MemoryUpdated } from "@zoonk/learn/memory/memory-updated";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { expectCount, focusOn, press } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import {
  TUTOR_ANSWER,
  nextFrames,
  stubTutorApi,
  tutorAnswerResponse,
  tutorAnswerStream,
} from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { getStrugglePauseMs } from "../lesson/_utils/lesson-struggle";
import { type PlayableLibraryStep } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep, teachingStep } from "../preview/preview-steps";
import { type LessonQuestionNavigation } from "../questions/lesson-question-navigation";

const TABLET_PORTRAIT = { height: 1180, width: 820 };

const HARNESS_VIEWPORT = { height: 720, width: 1280 };

async function showDrawerSize() {
  await page.viewport(TABLET_PORTRAIT.width, TABLET_PORTRAIT.height);
}

async function restoreViewport() {
  await page.viewport(HARNESS_VIEWPORT.width, HARNESS_VIEWPORT.height);
}

const FIRST_POLL_MS = 1200;

const SECOND_POLL_MS = 2400;

const FORMATTED_ANSWER = [
  "### Key idea",
  "- **Gravity** bends the path.\n- [Velocity](https://example.com) carries it forward.\n  - Tangential motion matters.",
  "1. Measure the speed.\n2. Compare the direction.",
  "> An orbit is continuous free fall.",
  "Use `orbitalSpeed` for the speed.",
  "```javascript\nconst orbitalSpeed = 7.8;\nconsole.log(orbitalSpeed);\n```",
  "| Quantity | Unit |\n| --- | --- |\n| Speed | km/s |",
  String.raw`The mean radius is $$\overline{r}$$ and the speed is:`,
  "$$\nv = \\sqrt{\\frac{GM}{r}}\n$$",
  "```mermaid\nflowchart TD\n  accTitle: How an orbit forms\n  accDescr: Gravity and forward motion produce an orbit.\n  A[Gravity] --> B[Orbit]\n  C[Forward motion] --> B\n```",
].join("\n\n");

function lessonWithTutor({
  pageSize,
  steps = [teachingStep("check")],
}: { pageSize?: number; steps?: PlayableLibraryStep[] } = {}) {
  const lesson = buildLesson(steps);
  return { api: stubTutorApi({ lesson, pageSize }), lesson };
}

function playLesson({
  lesson,
  navigation,
}: {
  lesson: ReturnType<typeof buildLesson>;
  navigation?: Partial<LessonQuestionNavigation>;
}) {
  renderLessonPlayer({ lesson, tutor: buildTutor(navigation) });
}

async function openTutor() {
  const askPip = page.getByRole("button", { name: "Ask Pip" });

  if (vi.isFakeTimers()) {
    await pressKeepingClock(askPip);
  } else {
    await askPip.click();
  }

  const sheet = page.getByRole("dialog");

  await expect.element(sheet.getByRole("heading", { name: "Pip" })).toBeVisible();

  return sheet;
}

function composer(sheet: Locator) {
  return sheet.getByRole("textbox", { name: "Ask a question" });
}

function sendButton(sheet: Locator) {
  return sheet.getByRole("button", { name: "Send" });
}

async function ask(sheet: Locator, question: string) {
  await composer(sheet).fill(question);
  await sendButton(sheet).click();
}

function freezeClock() {
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });

  onTestFinished(() => {
    vi.useRealTimers();
  });
}

/**
 * Vitest advances a fake clock while a click waits (https://github.com/vitest-dev/vitest/issues/11910),
 * which can run a poll first; a key press doesn't.
 */
async function pressKeepingClock(button: Locator) {
  await focusOn(button);
  await press("Enter");
}

function checkAgain(sheet: Locator) {
  return pressKeepingClock(sheet.getByRole("button", { name: "Check again" }));
}

function connectionLost() {
  return new TypeError("Failed to fetch");
}

function codeLines(block: Element): string[] {
  return [...block.querySelectorAll("[data-slot='code-line'] > div")].map(
    (line) => line.textContent ?? "",
  );
}

describe("asking the tutor", () => {
  beforeEach(showDrawerSize);

  afterEach(restoreViewport);

  it("keeps a late history preload in its own step and restores it on return", async () => {
    const { api, lesson } = lessonWithTutor({
      steps: [teachingStep("explanation"), teachingStep("explanation")],
    });

    const first = api.question({
      answer: "First part answer",
      question: "First part question",
      status: "completed",
    });

    const second = api.question({
      answer: "Second part answer",
      question: "Second part question",
      status: "completed",
      step: 1,
    });

    api.questions = [first, second];
    const releasePreload = api.hold("thread");
    playLesson({ lesson });

    await expect.poll(() => api.requests.thread).toBe(1);

    await page.getByRole("button", { name: /^Continue/u }).click();
    const sheet = await openTutor();

    await expect.element(sheet.getByText(second.question)).toBeVisible();

    await releasePreload();

    await expect.element(sheet.getByText(first.question)).not.toBeInTheDocument();

    await focusOn(sheet.getByRole("button", { name: "Close questions" }));
    await press("ArrowLeft");

    await expect.element(sheet).toHaveAccessibleDescription("Ask about this screen");

    await press("Escape");

    await expect.element(sheet).not.toBeInTheDocument();
    await expect.poll(() => document.activeElement?.matches("[data-enter]")).toBe(true);

    await press("ArrowLeft");

    await expect
      .element(page.getByRole("button", { name: "Previous screen" }))
      .toHaveAttribute("aria-disabled", "true");

    await openTutor();

    await expect.element(sheet.getByText(first.question)).toBeVisible();
    await expect.element(sheet.getByText(second.question)).not.toBeInTheDocument();
    expect(api.requests.thread).toBe(2);
  });

  it("asks about the checked answer in the lesson's language as a private question", async () => {
    const feedback = "A nuvem indica a probabilidade de encontrar o elétron.";

    const check = contentStep("check", {
      content: {
        basis: null,
        options: [
          { id: "size", isCorrect: false, reason: feedback, text: "O tamanho do elétron" },
          {
            id: "likely",
            isCorrect: true,
            reason: feedback,
            text: "Onde é mais provável encontrar o elétron",
          },
          { id: "path", isCorrect: false, reason: feedback, text: "O caminho exato do elétron" },
        ],
        question: "O que a nuvem eletrônica mostra?",
      },
    });

    const lesson = buildLesson([check], { language: "pt", title: "A nuvem eletrônica" });
    const api = stubTutorApi({ lesson });
    const walkThrough = "Me explique essa resposta passo a passo";
    const simpler = "Explique de um jeito mais simples";

    renderLessonPlayer({
      lesson,
      tutor: {
        ...buildTutor({}, { suggestions: [{ id: "simpler", label: simpler }] }),
        prompts: { walkThrough },
      },
    });

    await page.getByRole("radio", { name: "O tamanho do elétron" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByText(feedback)).toBeVisible();

    await expectAccessibleScreen("check answered wrong");

    expect(api.inputs).toHaveLength(0);

    const sheet = await openTutor();

    await expect.element(sheet.getByRole("button", { name: simpler })).toBeVisible();

    await sheet.getByRole("button", { name: walkThrough }).click();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();

    await expectAccessibleScreen("tutor about an answer");

    expect(api.inputs[0]).toMatchObject({
      context: {
        answer: { kind: "check", optionId: "size" },
        kind: "answer",
        stepId: check.id,
        stepNumber: 1,
      },
      question: walkThrough,
    });

    expect(api.inputs[0]?.suggestion).toBeUndefined();
  });

  it("recovers a lost question before sending a follow-up typed while it waited", async () => {
    const { api, lesson } = lessonWithTutor();
    const connectionDrops = Promise.withResolvers<null>();
    const followUp = "How does that connect to free fall?";

    api.next("create", async (serve) => {
      await serve();
      await connectionDrops.promise;
      throw connectionLost();
    });

    playLesson({ lesson });
    const sheet = await openTutor();
    const textbox = composer(sheet);
    const retry = sheet.getByRole("button", { name: "Retry last question" });

    await ask(sheet, "Can you explain the orbit again?");

    await expect.poll(() => api.questions).toHaveLength(1);

    await textbox.fill(followUp);
    const fieldBottom = textbox.element().getBoundingClientRect().bottom;
    connectionDrops.resolve(null);

    await expect
      .element(sheet.getByRole("alert"))
      .toHaveTextContent("We couldn’t send your last question. Try again.");

    await expect.element(textbox).toHaveValue(followUp);
    expect(textbox.element().getBoundingClientRect().bottom).toBe(fieldBottom);
    await expect.element(retry).toBeVisible();
    expect(api.questions).toHaveLength(1);

    await retry.click();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    await expect.element(textbox).toHaveValue(followUp);
    expect(api.inputs).toHaveLength(2);
    expect(api.inputs[1]?.requestId).toBe(api.inputs[0]?.requestId);
    expect(api.questions).toHaveLength(1);
    expect(api.requests.answer).toBe(1);

    await sendButton(sheet).click();
    await expectCount(sheet.getByText(TUTOR_ANSWER), 2);

    expect(api.inputs).toHaveLength(3);
    expect(api.inputs[2]?.requestId).not.toBe(api.inputs[0]?.requestId);
    expect(api.questions).toHaveLength(2);
  });

  it("keeps an answer finished elsewhere when a lost question is sent again", async () => {
    const { api, lesson } = lessonWithTutor();

    api.next("create", async (serve) => {
      await serve();
      throw connectionLost();
    });

    playLesson({ lesson });
    const sheet = await openTutor();
    const retry = sheet.getByRole("button", { name: "Retry last question" });
    await ask(sheet, "Explain this replay.");

    await expect.element(retry).toBeVisible();

    const [saved] = api.questions;
    api.complete(saved?.id ?? "");

    await retry.click();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    expect(api.questions).toHaveLength(1);
    expect(api.requests.answer).toBe(0);
  });

  it("lets a learner send a different question and retry a failed answer in place", async () => {
    const { api, lesson } = lessonWithTutor();

    api.next("answer", () => {
      api.questions = api.questions.map((question) => ({ ...question, status: "failed" as const }));
      throw connectionLost();
    });

    playLesson({ lesson });
    const sheet = await openTutor();
    await ask(sheet, "Can you explain gravity?");
    const retry = sheet.getByRole("button", { name: "Try again" });

    await expect.element(retry).toBeVisible();

    const release = api.hold("create");
    await composer(sheet).fill("What keeps a satellite in orbit?");

    await expect.element(sendButton(sheet)).toBeEnabled();

    await press("Enter");

    await expect.poll(() => api.requests.create).toBe(2);
    await expect.element(retry).toBeDisabled();

    await release();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();

    await userEvent.wheel(sheet.getByRole("log"), { delta: { y: -10_000 } });
    await retry.click();
    await expectCount(sheet.getByText(TUTOR_ANSWER), 2);

    expect(api.inputs.map(({ question }) => question)).toStrictEqual([
      "Can you explain gravity?",
      "What keeps a satellite in orbit?",
    ]);

    expect(api.questions.map(({ status }) => status)).toStrictEqual(["completed", "completed"]);
  });

  it("keeps a refused question unanswered, not failed, and offers Try again once its messages come back", async () => {
    // The day's clock is driven: on a real one, a slow machine passes the opening before the refusal
    // arrives, and a refusal already past on arrival rightly keeps the composer away.
    freezeClock();
    const { api, lesson } = lessonWithTutor();
    const reopensInMs = 60_000;
    const opens = new Date(Date.now() + reopensInMs);

    api.next("answer", () => {
      api.questions = api.questions.map((question) => ({ ...question, status: "failed" as const }));

      return Promise.resolve(
        Response.json(
          {
            error: {
              code: LESSON_PLAYER_ERROR_CODES.usageLimitReached,
              details: {
                limit: {
                  availableAt: opens.toISOString(),
                  limit: 100,
                  period: "rolling30Days",
                  resource: "tutorMessage",
                  tier: "free",
                },
              },
              message: "This plan's limit is reached",
            },
          },
          { status: 402 },
        ),
      );
    });

    playLesson({ lesson });
    const sheet = await openTutor();
    await composer(sheet).fill("A question just past the month's messages.");
    await pressKeepingClock(sendButton(sheet));

    await expect.element(sheet.getByText("This one wasn’t answered.")).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    await expect.element(sheet.getByRole("alert")).toBeVisible();

    await vi.advanceTimersByTimeAsync(reopensInMs);

    await expect.element(sheet.getByRole("alert")).not.toBeInTheDocument();
    await expect.element(sheet.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect.element(sheet.getByText("This one wasn’t answered.")).toBeVisible();

    await expect
      .element(sheet.getByText("We couldn’t finish this answer."))
      .not.toBeInTheDocument();
  });

  it("lets the learner answer a question another client left unfinished when this one conflicts with it", async () => {
    const { api, lesson } = lessonWithTutor();

    const remote = api.question({
      question: "A question started in another client.",
      status: "pending",
    });

    api.next("create", () => {
      api.questions = [...api.questions, remote];

      return Promise.resolve(
        Response.json({ error: "An unfinished question already exists" }, { status: 409 }),
      );
    });

    playLesson({ lesson });
    const sheet = await openTutor();
    await ask(sheet, "A local question waiting its turn.");

    await expect.element(sheet.getByText(remote.question)).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "Get answer" })).toBeVisible();
    expect(api.requests.answer).toBe(0);

    await sheet.getByRole("button", { name: "Get answer" }).click();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    await expect.element(composer(sheet)).toHaveValue("A local question waiting its turn.");
    expect(api.requests.create).toBe(1);
    expect(api.requests.answer).toBe(1);
  });
});

describe("tutor answers", () => {
  beforeEach(showDrawerSize);

  afterEach(restoreViewport);

  it("renders a streamed answer as Markdown while it arrives", async () => {
    const { api, lesson } = lessonWithTutor();
    const stream = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(stream.response));
    playLesson({ lesson });

    const sheet = await openTutor();
    await ask(sheet, "Explain the orbit.");
    stream.write("### Key idea\n\n");

    await expect.element(sheet.getByRole("heading", { level: 3, name: "Key idea" })).toBeVisible();
    await expect.element(sheet.getByText("Pip", { exact: true }).last()).toBeInTheDocument();
    await expect.element(sheet.getByText("Thinking…")).not.toBeInTheDocument();

    stream.write(FORMATTED_ANSWER.slice("### Key idea\n\n".length));
    stream.finish();
    stream.close();

    await expectCount(sheet.getByRole("listitem"), 5);

    await expect.element(sheet.getByRole("button", { name: "Velocity" })).toBeVisible();

    await expect
      .element(sheet.getByRole("blockquote").getByText("continuous free fall"))
      .toBeVisible();

    await expect
      .poll(() => codeLines(sheet.getByRole("group", { name: "Code" }).first().element()))
      .toStrictEqual(["const orbitalSpeed = 7.8;", "console.log(orbitalSpeed);"]);

    await expect
      .element(sheet.getByRole("table").getByRole("cell", { name: "km/s" }))
      .toBeVisible();

    await Promise.all([import("@streamdown/math"), import("@streamdown/mermaid")]);
    await expectCount(sheet.getByRole("math"), 2);

    // A diagram draws once the learner scrolls down to it.
    await userEvent.wheel(sheet.getByRole("log"), { delta: { y: 10_000 } });

    await expect.element(sheet.getByRole("document", { name: "How an orbit forms" })).toBeVisible();
  });

  it("is done once it's saved, and what memory learned follows", async () => {
    const { api, lesson } = lessonWithTutor();
    const stream = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(stream.response));

    playLesson({
      lesson,
      navigation: {
        renderMemoryUpdate: (changes) => <MemoryUpdated changes={changes} onUndo={vi.fn()} />,
      },
    });

    const sheet = await openTutor();
    const memoryUpdated = sheet.getByRole("status").filter({ hasText: "Memory updated:" });
    await ask(sheet, "Why doesn't it fall?");
    stream.write(TUTOR_ANSWER);
    stream.finish();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();

    await composer(sheet).fill("And the Moon?");

    await expect.element(sendButton(sheet)).toBeEnabled();
    await expect.element(memoryUpdated).not.toBeInTheDocument();

    stream.close([
      {
        action: "added",
        fact: { id: crypto.randomUUID(), statement: "Preparing for a pilot exam" },
        previous: null,
      },
    ]);

    await expect.element(memoryUpdated.getByText("Preparing for a pilot exam")).toBeVisible();
  });

  it("leaves out images in a generated answer", async () => {
    const { api, lesson } = lessonWithTutor();
    const imageUrl = "https://tracking.example.test/pixel.png";

    api.next("answer", () =>
      Promise.resolve(tutorAnswerResponse(`### Safe answer\n\n![Tracking pixel](${imageUrl})`)),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    await ask(sheet, "Show a safe answer.");

    await expect
      .element(sheet.getByRole("heading", { level: 3, name: "Safe answer" }))
      .toBeVisible();

    await expect
      .element(sheet.getByRole("img", { name: "Tracking pixel" }))
      .not.toBeInTheDocument();

    expect(performance.getEntriesByName(imageUrl)).toHaveLength(0);
  });
});

describe("answers still being written", () => {
  beforeEach(showDrawerSize);

  afterEach(restoreViewport);

  it("waits for a tap to answer a question saved before its answer started", async () => {
    const { api, lesson } = lessonWithTutor();

    const pending = api.question({
      question: "Please resume this pending question.",
      status: "pending",
    });

    api.questions = [pending];
    playLesson({ lesson });

    const sheet = await openTutor();

    await expect.element(sheet.getByText(pending.question)).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "Get answer" })).toBeVisible();
    await expect.element(sheet.getByText("Thinking…")).not.toBeInTheDocument();
    expect(api.requests.answer).toBe(0);

    await sheet.getByRole("button", { name: "Get answer" }).click();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    expect(api.requests.answer).toBe(1);
  });

  it("waits for another tap after reopening a pending question that failed to reach the API", async () => {
    const { api, lesson } = lessonWithTutor();

    api.questions = [
      api.question({
        question: "Please resume me after the connection returns.",
        status: "pending",
      }),
    ];

    api.fail("answer", 503);
    api.fail("question", 503);
    playLesson({ lesson });

    const sheet = await openTutor();
    await sheet.getByRole("button", { name: "Get answer" }).click();

    await expect.element(sheet.getByText("We couldn’t finish this answer.")).toBeVisible();

    await press("Escape");
    await openTutor();

    await expect.element(sheet.getByRole("button", { name: "Get answer" })).toBeVisible();
    expect(api.requests.answer).toBe(1);

    await sheet.getByRole("button", { name: "Get answer" }).click();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    expect(api.requests.answer).toBe(2);
  });

  it("reconciles an answer that kept running after a reload", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    const running = api.question({
      question: "Please finish this running question.",
      status: "running",
    });

    api.questions = [running];

    api.next("question", (serve) => {
      api.complete(running.id);
      return serve();
    });

    playLesson({ lesson });
    const sheet = await openTutor();

    await expect.element(sheet.getByText(running.question)).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "Check again" })).toBeVisible();

    await vi.advanceTimersByTimeAsync(FIRST_POLL_MS);

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    expect(api.requests.thread).toBe(1);
    expect(api.requests.question).toBe(1);
  });

  it("recovers an abandoned answer when the learner checks again", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    api.questions = [
      api.question({ question: "Please recover this interrupted answer.", status: "running" }),
    ];

    playLesson({ lesson });
    const sheet = await openTutor();
    await composer(sheet).fill("My follow-up question.");

    await expect.element(sendButton(sheet)).toBeDisabled();

    await checkAgain(sheet);

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    await expect.element(sendButton(sheet)).toBeEnabled();
    expect(api.questions).toHaveLength(1);
    expect(api.requests.answer).toBe(1);
  });

  it("keeps waiting when another session is still writing the answer", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    const running = api.question({
      question: "Please wait for my other session.",
      status: "running",
    });

    api.questions = [running];

    api.fail("answer", 409);

    playLesson({ lesson });
    const sheet = await openTutor();
    await composer(sheet).fill("My follow-up question.");

    await checkAgain(sheet);

    await expect.poll(() => api.requests.answer).toBe(1);
    await expect.element(sheet.getByRole("button", { name: "Check again" })).toBeEnabled();
    await expect.element(sheet.getByText("Thinking…")).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    await expect.element(sendButton(sheet)).toBeDisabled();
    expect(api.questions[0]?.status).toBe("running");

    api.complete(running.id);
    await checkAgain(sheet);

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    await expect.element(sendButton(sheet)).toBeEnabled();
  });

  it("keeps polling an answer after a failed check", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    const running = api.question({
      question: "Please keep checking this answer.",
      status: "running",
    });

    api.questions = [running];
    api.fail("question", 503);
    playLesson({ lesson });

    const sheet = await openTutor();

    await expect.element(sheet.getByText(running.question)).toBeVisible();

    await vi.advanceTimersByTimeAsync(FIRST_POLL_MS);

    await expect.poll(() => api.requests.question).toBe(1);

    api.complete(running.id);
    await vi.advanceTimersByTimeAsync(SECOND_POLL_MS);

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    expect(api.requests.thread).toBe(1);
    expect(api.requests.question).toBe(2);
  });

  it("pauses polling while the learner is offline", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    const running = api.question({
      question: "Please wait until the connection returns.",
      status: "running",
    });

    api.questions = [running];
    playLesson({ lesson });
    const sheet = await openTutor();

    await expect.element(sheet.getByText(running.question)).toBeVisible();

    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    onTestFinished(() => onLine.mockRestore());
    await vi.advanceTimersByTimeAsync(10_000);

    expect(api.requests.question).toBe(0);

    api.complete(running.id);
    onLine.mockReturnValue(true);
    globalThis.dispatchEvent(new Event("online"));

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    expect(api.requests.question).toBe(1);
  });

  it("stops polling and offers sign-in when the session expires", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    const running = api.question({
      question: "Please stop checking after my session expires.",
      status: "running",
    });

    api.questions = [running];
    api.fail("question", 401);
    playLesson({ lesson });

    const sheet = await openTutor();

    await expect.element(sheet.getByText(running.question)).toBeVisible();

    await vi.advanceTimersByTimeAsync(FIRST_POLL_MS);

    await expect.element(sheet.getByText(/logged out/iu)).toBeVisible();
    await expect.element(sheet.getByRole("link", { name: "Log in" })).toBeVisible();

    await vi.advanceTimersByTimeAsync(5000);

    expect(api.requests.thread).toBe(1);
    expect(api.requests.question).toBe(1);
  });
});

describe("tutor history", () => {
  beforeEach(showDrawerSize);

  afterEach(restoreViewport);

  it("loads history again when the sheet first opens after its preload failed", async () => {
    const { api, lesson } = lessonWithTutor();

    const saved = api.question({
      answer: "The saved explanation is available again.",
      question: "Show my saved question after the connection recovers.",
      status: "completed",
    });

    api.questions = [saved];
    api.fail("thread", 503);
    playLesson({ lesson });

    await expect.poll(() => api.requests.thread).toBe(1);

    const sheet = await openTutor();

    await expect.element(sheet.getByText(saved.question)).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(api.requests.thread).toBe(2);
  });

  it("keeps saved history in view but holds sending while it refreshes", async () => {
    const { api, lesson } = lessonWithTutor();

    const saved = api.question({
      answer: TUTOR_ANSWER,
      question: "A saved question remains visible while refreshing.",
      status: "completed",
    });

    api.questions = [saved];
    playLesson({ lesson });
    const sheet = await openTutor();

    await expect.element(sheet.getByText(saved.question)).toBeVisible();

    await press("Escape");

    const releaseRefresh = api.hold("thread");
    await openTutor();

    await expect.poll(() => api.requests.thread).toBe(2);
    await expect.element(sheet.getByText(saved.question)).toBeVisible();

    await composer(sheet).fill("Wait for the refresh.");

    await expect.element(sendButton(sheet)).toBeDisabled();

    await releaseRefresh();

    await expect.element(sendButton(sheet)).toBeEnabled();
  });

  it("ignores an older refresh that arrives after a newer one", async () => {
    const { api, lesson } = lessonWithTutor();

    const savedQuestion = (name: string) =>
      api.question({ answer: `${name} answer`, question: `${name} question`, status: "completed" });

    api.questions = [savedQuestion("Initial")];
    playLesson({ lesson });
    const sheet = await openTutor();
    const stale = sheet.getByText("Stale question");
    const newest = sheet.getByText("Newest question");

    await expect.element(sheet.getByText("Initial question")).toBeVisible();

    await press("Escape");

    api.questions = [savedQuestion("Stale")];
    const releaseStale = api.hold("thread");
    await openTutor();

    await expect.poll(() => api.requests.thread).toBe(2);

    await press("Escape");

    api.questions = [savedQuestion("Newest")];
    await openTutor();

    await expect.element(newest).toBeVisible();
    await expect.element(stale).not.toBeInTheDocument();

    await releaseStale();

    await expect.element(newest).toBeVisible();
    await expect.element(stale).not.toBeInTheDocument();
  });

  it("ignores an earlier page that arrives after the latest page refreshed", async () => {
    const { api, lesson } = lessonWithTutor({ pageSize: 2 });

    api.questions = ["Old", "Middle", "Latest"].map((name) =>
      api.question({
        answer: `${name} question before refresh answer`,
        question: `${name} question before refresh`,
        status: "completed",
      }),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    const loadEarlier = sheet.getByRole("button", { name: "Load earlier questions" });
    const old = sheet.getByText("Old question before refresh", { exact: true });

    await expect
      .element(sheet.getByText("Middle question before refresh", { exact: true }))
      .toBeVisible();

    const releaseEarlier = api.hold("thread");
    await loadEarlier.click();

    await expect.poll(() => api.requests.thread).toBe(2);

    const latest = api.question({
      answer: "Latest question after refresh answer",
      question: "Latest question after refresh",
      status: "completed",
    });

    api.questions = [...api.questions, latest];
    await press("Escape");
    await openTutor();

    await expect.element(sheet.getByText(latest.question, { exact: true })).toBeVisible();

    await releaseEarlier();

    await expect.element(old).not.toBeInTheDocument();
    await expect.element(loadEarlier).toBeVisible();

    await loadEarlier.click();

    await expect.element(old).toBeVisible();

    await expect
      .element(sheet.getByText("Middle question before refresh", { exact: true }))
      .toBeVisible();

    await expect
      .element(sheet.getByText("Latest question before refresh", { exact: true }))
      .toBeVisible();

    await expect.element(sheet.getByText(latest.question, { exact: true })).toBeVisible();
  });

  it("keeps earlier history while the latest answer is reconciled", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor({ pageSize: 1 });

    const older = api.question({
      answer: "An older saved answer.",
      question: "An older saved question.",
      status: "completed",
    });

    const running = api.question({
      question: "The latest answer is still running.",
      status: "running",
    });

    api.questions = [older, running];
    playLesson({ lesson });

    const sheet = await openTutor();
    await pressKeepingClock(sheet.getByRole("button", { name: "Load earlier questions" }));

    await expect.element(sheet.getByText(older.question)).toBeVisible();

    await vi.advanceTimersByTimeAsync(FIRST_POLL_MS);

    await expect.poll(() => api.requests.question).toBe(1);

    api.complete(running.id);
    await vi.advanceTimersByTimeAsync(SECOND_POLL_MS);

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    await expect.element(sheet.getByText(older.question)).toBeVisible();
    await expect.element(sheet.getByText(older.answer ?? "")).toBeVisible();
  });
});

describe("the learner's buddy", () => {
  beforeEach(showDrawerSize);

  afterEach(restoreViewport);

  it('explains the screen more simply in one tap on "I didn\'t get this"', async () => {
    const reading = teachingStep("explanation");
    const { api, lesson } = lessonWithTutor({ steps: [reading] });
    api.next("answer", () => Promise.resolve(tutorAnswerResponse(TUTOR_ANSWER)));
    playLesson({ lesson });

    await page.getByRole("button", { name: "I didn’t get this" }).click();

    await expect.element(page.getByRole("dialog").getByText(TUTOR_ANSWER)).toBeVisible();

    expect(api.inputs).toStrictEqual([
      expect.objectContaining({
        context: expect.objectContaining({ kind: "step", stepId: reading.id }),
        question: "Explain it more simply",
        suggestion: "simpler",
      }),
    ]);
  });
});

function lessonAside() {
  return page.getByRole("complementary", { name: "Help with this screen" });
}

function asideComposer() {
  return lessonAside().getByRole("textbox", { name: /^Ask .+ about /u });
}

function dockedConversation() {
  return page.getByRole("region", { name: "Questions to Pip" });
}

const WHY_MISSED = "Why isn't it the size?";

async function missAndAskWhy() {
  await page.getByRole("radio", { name: "The electron's size" }).click();
  await page.getByRole("button", { name: /^Check/u }).click();
  await asideComposer().fill(WHY_MISSED);
  await press("Enter");

  await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();
}

describe("docked beside the lesson", () => {
  it("can ask the tutor below a scrolling outline", async () => {
    await atViewport({ height: 450, width: 1280 }, async () => {
      const { lesson } = lessonWithTutor({
        steps: Array.from({ length: 10 }, (_, index) =>
          explanationStep({
            text: "Where is the electron?",
            title: `Electron clouds ${index + 1}`,
          }),
        ),
      });

      renderLessonPlayer({ lesson, outline: true, tutor: buildTutor() });

      await expect.element(page.getByRole("region", { name: "Outline" })).toBeVisible();

      await asideComposer().click();
      await asideComposer().fill("What is a cloud?");
      await press("Enter");

      await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();
    });
  });

  it("asks from the aside's composer and shows the answer beside the question", async () => {
    const { api, lesson } = lessonWithTutor();
    const [check] = lesson.steps;
    playLesson({ lesson });

    await expect.element(page.getByRole("button", { name: "Ask Pip" })).not.toBeInTheDocument();

    await asideComposer().fill("Why does the cloud show chances?");
    await press("Enter");

    const conversation = dockedConversation();

    await expect.element(conversation.getByText(TUTOR_ANSWER)).toBeVisible();
    await expect.element(page.getByRole("radio", { name: "The electron's size" })).toBeVisible();

    await expectAccessibleScreen("the buddy docked beside a question");

    expect(api.inputs[0]).toMatchObject({
      context: { kind: "step", stepId: check?.id },
      question: "Why does the cloud show chances?",
    });

    const name = conversation.getByText("Pip", { exact: true }).first().element();
    const toggle = page.getByRole("button", { name: "Collapse sidebar" }).element();

    expect(name.getBoundingClientRect().right).toBeLessThanOrEqual(
      toggle.getBoundingClientRect().left,
    );

    await conversation.getByRole("button", { name: "From the lesson" }).click();

    await expect.element(conversation).not.toBeInTheDocument();

    await lessonAside().getByRole("button", { name: "1 question" }).click();

    await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();
  });

  it("keeps what the buddy said about a miss out of the question coming back until it's checked", async () => {
    const { api, lesson } = lessonWithTutor();
    playLesson({ lesson });
    await missAndAskWhy();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await asideComposer().fill("Any hint?");
    await press("Enter");

    const conversation = dockedConversation();

    await expect.element(conversation.getByText("Any hint?")).toBeVisible();
    await expect.element(conversation.getByText(WHY_MISSED)).not.toBeInTheDocument();
    expect(api.inputs[1]).toMatchObject({ context: { kind: "step" }, question: "Any hint?" });

    await page
      .getByRole("radio", { name: "Where the electron is most likely to be found" })
      .click();

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(conversation.getByText(WHY_MISSED)).toBeVisible();
  });

  it("keeps a screen's conversation with it, a tap away on its aside when the learner comes back", async () => {
    const { lesson } = lessonWithTutor({
      steps: [teachingStep("explanation"), teachingStep("explanation")],
    });

    playLesson({ lesson });
    await asideComposer().fill("Why a cloud?");
    await press("Enter");

    await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(dockedConversation()).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect
      .element(page.getByRole("button", { name: "Previous screen" }))
      .toHaveAttribute("aria-disabled", "true");

    await expect.element(dockedConversation()).not.toBeInTheDocument();
    await expect.element(asideComposer()).not.toHaveFocus();

    await lessonAside().getByRole("button", { name: "1 question" }).click();

    await expect.element(dockedConversation().getByText("Why a cloud?")).toBeVisible();
  });

  it("offers help after a long pause in a language lesson, only on a screen the learner hasn't asked the buddy about", async () => {
    freezeClock();
    const reading = teachingStep("explanation");
    const lesson = buildLesson([reading, teachingStep("explanation")], { targetLanguage: "es" });
    stubTutorApi({ lesson });
    const pauseMs = getStrugglePauseMs(reading) ?? 0;
    const offer = page.getByRole("button", { name: "No thanks" });

    const pause = async () => {
      await vi.advanceTimersByTimeAsync(pauseMs);
      await nextFrames();
    };

    playLesson({ lesson });
    await asideComposer().fill("Why a cloud?");
    await press("Enter");

    await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();

    await pause();

    await expect.element(offer).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(lessonAside().getByRole("button", { name: "1 question" })).toBeVisible();

    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await pause();

    await expect.element(offer).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();
    await pause();

    await expect.element(offer).toBeVisible();

    await page.getByRole("button", { name: "Expand sidebar" }).click();

    await expect.element(offer).not.toBeInTheDocument();
  });

  it('fills in the simpler suggestion when "I didn\'t get this" is tapped while a question is on its way', async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    const saveQuestion = api.hold("create");
    playLesson({ lesson });

    const didntGetIt = page.getByRole("button", { name: "I didn’t get this" });
    await didntGetIt.click();

    await expect.element(dockedConversation().getByText("Explain it more simply")).toBeVisible();

    await didntGetIt.click();

    await expect.element(asideComposer()).toHaveValue("Explain it more simply");

    await saveQuestion();

    expect(api.requests.create).toBe(1);
  });
});

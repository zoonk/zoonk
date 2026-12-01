import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import { TaskAsideContent } from "@zoonk/learn/_components/task-layout";
import { MemoryUpdated } from "@zoonk/learn/memory/memory-updated";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { type Locator, page, userEvent } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { expectCount, expectMathVisible, focusOn, press } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { onDevice } from "../_test-utils/device-media";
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
import { contentStep, teachingStep } from "../preview/preview-steps";
import { type LessonQuestionNavigation } from "../questions/lesson-question-navigation";

const PHONE = { height: 812, width: 375 };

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

const CODE_QUESTION_PROGRAM = "```python\nfor i in range(3):\n    print(i)\n```";

function codeOption({ code, id, isCorrect }: { code: string; id: string; isCorrect: boolean }) {
  return { id, isCorrect, reason: "It starts at 0.", text: `\`\`\`python\n${code}\n\`\`\`` };
}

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

/** A short break's notice, as it shows `left` of its wait. */
function showsWait(left: string) {
  return new RegExp(`^Take a short break\\. You can try again in ${left}\\.`, "u");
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

/** An on-screen keyboard as the browser reports it: the visible part of the page shrinks to `visibleHeight`. */
function showKeyboard(visibleHeight: number) {
  const original = globalThis.visualViewport;

  const keyboard = Object.assign(new EventTarget(), {
    height: visibleHeight,
    offsetLeft: 0,
    offsetTop: 0,
    pageLeft: 0,
    pageTop: 0,
    scale: 1,
    width: globalThis.innerWidth,
  });

  Object.defineProperty(globalThis, "visualViewport", { configurable: true, value: keyboard });

  onTestFinished(() => {
    Object.defineProperty(globalThis, "visualViewport", { configurable: true, value: original });
  });
}

function distanceFromBottom(log: Locator) {
  const element = log.element();
  return element.scrollHeight - element.scrollTop - element.clientHeight;
}

describe("asking the tutor", () => {
  beforeEach(showDrawerSize);
  afterEach(restoreViewport);

  it.each([
    { keyboardAt: 460, name: "phone", size: PHONE },
    { keyboardAt: 380, name: "tablet held sideways", size: { height: 768, width: 1000 } },
  ])("keeps the field above the on-screen keyboard on a $name", async ({ keyboardAt, size }) => {
    await atViewport(size, async () => {
      const { lesson } = lessonWithTutor();
      showKeyboard(keyboardAt);
      playLesson({ lesson });

      const sheet = await openTutor();
      await composer(sheet).click();

      await expect
        .poll(() => composer(sheet).element().getBoundingClientRect().bottom)
        .toBeLessThanOrEqual(keyboardAt);
    });
  });

  it("heads a guest's question sheet with the guest's own buddy", async () => {
    renderLessonPlayer({
      lesson: buildLesson([teachingStep("check")]),
      tutor: { ...buildTutor(), canAsk: false },
    });

    await page.getByRole("button", { name: "Ask Pip" }).click();

    await expect
      .element(
        page.getByRole("dialog").getByRole("heading", { name: "Ask Pip with a free account" }),
      )
      .toBeVisible();
  });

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
    await expect.element(sheet.getByText("Ask about this screen")).toBeVisible();
    await press("Escape");
    await expect.element(sheet).not.toBeInTheDocument();
    await press("ArrowLeft");

    await expect
      .element(page.getByRole("button", { name: "Previous screen" }))
      .toHaveAttribute("aria-disabled", "true");

    await openTutor();
    await expect.element(sheet.getByText(first.question)).toBeVisible();
    await expect.element(sheet.getByText(second.question)).not.toBeInTheDocument();
    expect(api.requests.thread).toBe(2);
  });

  it("asks about the answer just checked, with that answer as context", async () => {
    const { api, lesson } = lessonWithTutor();
    const [check] = lesson.steps;
    playLesson({ lesson });

    await page.getByRole("radio", { name: "The electron's size" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect
      .element(
        page.getByText("The cloud is far bigger than the electron. It maps chances, not size."),
      )
      .toBeVisible();

    await expectAccessibleScreen("check answered wrong");
    expect(api.inputs).toHaveLength(0);

    const sheet = await openTutor();
    await ask(sheet, "Why isn't it this one?");
    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    await expectAccessibleScreen("tutor about an answer");

    expect(api.inputs[0]).toMatchObject({
      context: {
        answer: { kind: "check", optionId: "size" },
        kind: "answer",
        stepId: check?.id,
        stepNumber: 1,
      },
      question: "Why isn't it this one?",
    });
  });

  it("quotes a guess's question without the code shown above it", async () => {
    const { lesson } = lessonWithTutor({
      steps: [
        contentStep("hook", {
          content: {
            options: [
              { id: "one", isCorrect: false, text: "`1`" },
              { id: "zero", isCorrect: true, text: "`0`" },
            ],
            question: `What does this print first?\n${CODE_QUESTION_PROGRAM}`,
            reveal: "It prints 0 first.",
            variant: "guess",
          },
        }),
      ],
    });

    playLesson({ lesson });
    const sheet = await openTutor();

    expect(sheet.element().querySelector("[data-slot='tutor-quote']")?.textContent).toBe(
      "About “What does this print first?”",
    );
  });

  it("quotes a picked code option as one line of code, never as raw Markdown", async () => {
    const { lesson } = lessonWithTutor({
      steps: [
        contentStep("check", {
          content: {
            basis: null,
            options: [
              codeOption({ code: "print(1)\nprint(2)", id: "one", isCorrect: false }),
              codeOption({ code: "print(0)", id: "zero", isCorrect: true }),
            ],
            question: `What does this print first?\n${CODE_QUESTION_PROGRAM}`,
          },
        }),
      ],
    });

    playLesson({ lesson });

    await page.getByRole("radio", { name: "Line 1: print(1) Line 2: print(2)" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();
    await expect.element(page.getByText("It starts at 0.")).toBeVisible();

    const sheet = await openTutor();
    const quote = sheet.element().querySelector("[data-slot='tutor-quote']");

    expect(quote?.textContent).toBe(
      "You picked print(1) print(2) on “What does this print first?”",
    );

    expect(quote?.querySelector("[data-slot='code-snippet']")).toBeNull();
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
    connectionDrops.resolve(null);

    await expect
      .element(sheet.getByRole("alert"))
      .toHaveTextContent("We couldn't send your last question. Try again.");

    await expect.element(textbox).toHaveValue(followUp);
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

  it.each([
    { action: "Log in", status: 401 },
    { action: "Subscribe", status: 402 },
  ])("offers $action when the API refuses a question with $status", async ({ action, status }) => {
    const { api, lesson } = lessonWithTutor();
    api.fail("create", status);
    playLesson({ lesson });

    const sheet = await openTutor();
    await ask(sheet, "Can I ask this?");
    await expect.element(sheet.getByRole("alert")).toBeVisible();
    await expect.element(sheet.getByRole("link", { name: action })).toBeVisible();

    await composer(sheet).click();
    await press("Enter");
    expect(api.requests.create).toBe(1);
  });

  it("offers a subscription and stops sending once a free learner's daily allowance is used", async () => {
    const { api, lesson } = lessonWithTutor();

    api.next("answer", () => {
      api.questions = api.questions.map((question) => ({ ...question, status: "failed" as const }));

      return Promise.resolve(
        Response.json(
          {
            error: {
              code: LESSON_PLAYER_ERROR_CODES.usageLimitReached,
              details: {
                limit: { limit: 10, period: "day", resource: "tutorMessage", tier: "free" },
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
    const limitReached = sheet.getByRole("alert").filter({ hasText: /No more messages today/iu });
    const subscribe = sheet.getByRole("link", { name: "Subscribe" });

    await ask(sheet, "Explain this within my limit.");
    await expect.element(limitReached).toBeVisible();

    await expect
      .element(sheet.getByText("More tomorrow, or subscribe to keep going."))
      .toBeVisible();

    await expect.element(subscribe).toBeVisible();
    await expect.element(sheet.getByText("This one wasn't answered.")).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(api.requests.answer).toBe(1);

    await expect.element(composer(sheet)).toBeVisible();
    await expect.element(sendButton(sheet)).toBeDisabled();

    await press("Escape");
    await openTutor();
    await expect.element(limitReached).toBeVisible();
    await expect.element(subscribe).toBeVisible();
    await expect.element(sendButton(sheet)).toBeDisabled();
    expect(api.requests.answer).toBe(1);
  });

  it("keeps a question the limit refuses in the composer, and sends it once the short wait is over", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();
    const waitSeconds = 90;

    api.next("create", () =>
      Promise.resolve(
        Response.json(
          {
            error: {
              code: LESSON_PLAYER_ERROR_CODES.slowDown,
              details: { retryAfterSeconds: waitSeconds },
              message: "Slow down",
            },
          },
          { status: 429 },
        ),
      ),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    const question = "Why does the sky look blue and not violet?";
    await composer(sheet).fill(question);
    await pressKeepingClock(sendButton(sheet));

    // The notice shows the wait left, and a screen reader hears it as it was first given, once.
    const wait = sheet.getByRole("alert");
    const said = /Take a short break\. You can try again in 2 minutes\.$/u;

    await expect.element(wait).toMatchTextContent(showsWait("2 minutes"));
    await expect.element(wait).toMatchTextContent(said);
    await expect.element(composer(sheet)).toHaveValue(question);
    await expect.element(sendButton(sheet)).toBeDisabled();
    expect(api.questions).toHaveLength(0);

    await composer(sheet).fill(`${question} Or purple?`);
    await expect.element(sendButton(sheet)).toBeDisabled();

    await vi.advanceTimersByTimeAsync(30 * 1000);
    await expect.element(wait).toMatchTextContent(showsWait("1 minute"));

    await vi.advanceTimersByTimeAsync(1000);
    await expect.element(wait).toMatchTextContent(showsWait("59 seconds"));
    await expect.element(wait).toMatchTextContent(said);
    await expect.element(sendButton(sheet)).toBeDisabled();

    // The countdown is hidden from a screen reader, which hears the first wait in its place.
    await expect
      .element(
        wait.getByText("Take a short break. You can try again in 59 seconds.", { exact: true }),
      )
      .toHaveAttribute("aria-hidden", "true");

    await expect
      .element(
        wait.getByText("Take a short break. You can try again in 2 minutes.", { exact: true }),
      )
      .not.toHaveAttribute("aria-hidden");

    const waitOver = sheet.getByRole("status").filter({ hasText: "You can try again now." });
    await expect.element(waitOver).not.toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(59 * 1000);

    await expect.element(sheet.getByRole("alert")).not.toBeInTheDocument();
    await expect.element(sendButton(sheet)).toBeEnabled();
    await expect.element(waitOver).toBeInTheDocument();

    await pressKeepingClock(sendButton(sheet));
    await expect.element(sheet.getByText(`${question} Or purple?`)).toBeVisible();
    expect(api.requests.create).toBe(2);
  });

  it("gives the day more messages come back once a free learner's messages for the month are used", async () => {
    const { api, lesson } = lessonWithTutor();
    const opens = new Date(Date.now() + 5 * MS_PER_DAY);
    const day = new Intl.DateTimeFormat("en", { day: "numeric", month: "long" }).format(opens);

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

    await ask(sheet, "One more question this month.");

    await expect
      .element(sheet.getByRole("alert").filter({ hasText: /You've used your messages/u }))
      .toBeVisible();

    await expect
      .element(sheet.getByText(`More on ${day}, or subscribe to keep going.`))
      .toBeVisible();

    await expect.element(sheet.getByRole("link", { name: "Subscribe" })).toBeVisible();
    await expect.element(sendButton(sheet)).toBeDisabled();
  });

  it("keeps the notice, with no day, for a refusal whose day the device's clock already shows as past", async () => {
    const { api, lesson } = lessonWithTutor();
    const passedByThisClock = new Date(Date.now() - 60 * 1000);

    api.next("answer", () => {
      api.questions = api.questions.map((question) => ({ ...question, status: "failed" as const }));

      return Promise.resolve(
        Response.json(
          {
            error: {
              code: LESSON_PLAYER_ERROR_CODES.usageLimitReached,
              details: {
                limit: {
                  availableAt: passedByThisClock.toISOString(),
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
    await ask(sheet, "A question refused by a server behind this clock.");

    await expect
      .element(sheet.getByRole("alert").filter({ hasText: /You've used your messages/u }))
      .toBeVisible();

    await expect.element(sheet.getByRole("link", { name: "Subscribe" })).toBeVisible();
    await expect.element(sendButton(sheet)).toBeDisabled();
    await expect.element(sheet.getByText("You can try again now.")).not.toBeInTheDocument();
    await expect.element(sheet.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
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

    await expect.element(sheet.getByText("This one wasn't answered.")).toBeVisible();
    await expect.element(sheet.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    await expect.element(sheet.getByRole("alert")).toBeVisible();

    await vi.advanceTimersByTimeAsync(reopensInMs);

    await expect.element(sheet.getByRole("alert")).not.toBeInTheDocument();
    await expect.element(sheet.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect.element(sheet.getByText("This one wasn't answered.")).toBeVisible();

    await expect
      .element(sheet.getByText("We couldn't finish this answer."))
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

  it("holds a new question until a failed answer is retried", async () => {
    const { api, lesson } = lessonWithTutor();

    api.questions = [
      api.question({ question: "Please retry this answer before my follow-up.", status: "failed" }),
    ];

    playLesson({ lesson });
    const sheet = await openTutor();
    await composer(sheet).fill("A follow-up question.");
    await expect.element(sendButton(sheet)).toBeDisabled();

    await sheet.getByRole("button", { name: "Try again" }).click();
    await expect.element(sendButton(sheet)).toBeEnabled();
    await sendButton(sheet).click();

    await expectCount(sheet.getByText(TUTOR_ANSWER), 2);
    expect(api.requests.answer).toBe(2);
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

  it("draws an answer's code as a lesson does, from a half-written block on", async () => {
    await atViewport(PHONE, async () => {
      const { api, lesson } = lessonWithTutor();
      const stream = tutorAnswerStream();
      api.next("answer", () => Promise.resolve(stream.response));
      playLesson({ lesson });

      const sheet = await openTutor();
      await ask(sheet, "How do I print two lines?");
      stream.write("Call `print` once per line:\n\n```python\nprint('first')\nprint('sec");

      const code = sheet.getByRole("group", { name: "Code" });
      await expect.element(code).toBeVisible();
      await expect.poll(() => codeLines(code.element())[0]).toBe("print('first')");

      stream.write("ond')\n```\n\nEach call ends its line.");
      stream.finish();
      stream.close();

      await expect.element(sheet.getByText("Each call ends its line.")).toBeVisible();
      expect(codeLines(code.element())).toStrictEqual(["print('first')", "print('second')"]);
      await expect.element(sheet.getByRole("code").filter({ hasText: /^print$/u })).toBeVisible();

      expect(
        sheet
          .element()
          .querySelector("[data-streamdown='code-block'], [data-streamdown='inline-code']"),
      ).toBeNull();

      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    });
  });

  it("draws an answer's math without downloading a stylesheet for it", async () => {
    const { api, lesson } = lessonWithTutor();

    api.next("answer", () =>
      Promise.resolve(tutorAnswerResponse("The speed is:\n\n$$\nv = \\sqrt{\\frac{GM}{r}}\n$$")),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    await ask(sheet, "How fast is an orbit?");

    await expectMathVisible(sheet.getByRole("math"));

    const stylesheets = performance
      .getEntriesByType("resource")
      .filter((entry) => /katex.*\.css/u.test(entry.name));

    expect(stylesheets).toHaveLength(0);
  });

  it("typesets LaTeX delimiters as the answer streams and after it finishes", async () => {
    const { api, lesson } = lessonWithTutor();
    const stream = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(stream.response));
    playLesson({ lesson });

    const sheet = await openTutor();
    await ask(sheet, "What is the starting value?");
    stream.write(String.raw`The starting value is \(S_`);
    await expect.element(sheet.getByText(/The starting value is/u)).toBeVisible();
    await expectCount(sheet.getByRole("math"), 0);

    stream.write(String.raw`0\). Keep $5 as text.`);
    await expectMathVisible(sheet.getByRole("math"));
    await expect.element(sheet.getByText(/Keep \$5 as text\./u)).toBeVisible();

    stream.finish();
    stream.close();
    await expectMathVisible(sheet.getByRole("math"));
  });

  it("draws a boxed result's box and a cancelled factor's stroke, in forced colors too", async () => {
    const { api, lesson } = lessonWithTutor();

    api.next("answer", () =>
      Promise.resolve(
        tutorAnswerResponse(
          String.raw`So $$\frac{\cancel{2}x}{\cancel{\color{red}{2}}} = x$$, and $$\boxed{x = 5}$$.`,
        ),
      ),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    await ask(sheet, "Can you simplify it?");
    await expectCount(sheet.getByRole("math"), 2);

    /** Whether each enclosure looks different with its box or stroke made invisible. */
    const drawn = async (notation: string) => {
      const rows = [...sheet.element().querySelectorAll<HTMLElement>(`[notation~='${notation}']`)];

      return rows.reduce<Promise<boolean[]>>(async (earlier, row) => {
        const seen = await earlier;
        const decorated = await page.screenshot({ element: row, save: false });
        row.style.setProperty("border-color", "transparent", "important");
        row.style.setProperty("background-image", "none", "important");
        const bare = await page.screenshot({ element: row, save: false });
        row.style.removeProperty("border-color");
        row.style.removeProperty("background-image");
        return [...seen, decorated !== bare];
      }, Promise.resolve([]));
    };

    const struck = async () => {
      const row = sheet.element().querySelector("[notation~='updiagonalstrike']:has([mathcolor])");
      const redFactor = row?.querySelector("[mathcolor]");

      return {
        redFactorInTextColor:
          row && redFactor
            ? getComputedStyle(redFactor).color === getComputedStyle(row).color
            : null,
        strokes: await drawn("updiagonalstrike"),
      };
    };

    await expect(drawn("box")).resolves.toStrictEqual([true]);

    await expect(struck()).resolves.toStrictEqual({
      redFactorInTextColor: false,
      strokes: [true, true],
    });

    await expect(onDevice({ forcedColors: "active" }, struck)).resolves.toStrictEqual({
      redFactorInTextColor: true,
      strokes: [true, true],
    });
  });

  it("gives Tab to a formula wider than the answer, and not to one that fits", async () => {
    await atViewport(PHONE, async () => {
      const { api, lesson } = lessonWithTutor();
      const wide = String.raw`E = \frac{(6{,}63 \times 10^{-34}\ \text{J·s})(3{,}00 \times 10^{8}\ \text{m/s})}{7{,}00 \times 10^{-7}\ \text{m}} \approx 2{,}84 \times 10^{-19}\ \text{J} \approx 1{,}8\ \text{eV}`;

      api.next("answer", () =>
        Promise.resolve(tutorAnswerResponse(`$$\n${wide}\n$$\n\n$$\na + b = c\n$$`)),
      );

      playLesson({ lesson });
      const sheet = await openTutor();
      await ask(sheet, "How much energy does a photon carry?");
      await expectCount(sheet.getByRole("math"), 2);

      await expect
        .poll(() => sheet.element().querySelectorAll("[data-slot='display-math'] > [tabindex]"))
        .toHaveLength(1);
    });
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

  it("confirms an external link in an accessible dialog", async () => {
    const { api, lesson } = lessonWithTutor();

    api.next("answer", () =>
      Promise.resolve(
        tutorAnswerResponse("See [An outside example](https://example.com) for more."),
      ),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    await ask(sheet, "Explain with an outside source.");

    const link = sheet.getByRole("button", { name: "An outside example" });
    await link.click();

    const confirmation = page.getByRole("alertdialog", { name: "Open this link?" });
    const cancel = confirmation.getByRole("button", { name: "Cancel" });
    const open = confirmation.getByRole("button", { name: "Open link" });
    await expect.element(confirmation).toHaveFocus();
    await expect.element(open).toHaveAttribute("aria-keyshortcuts", "Enter");
    await press("Tab");
    await expect.element(cancel).toHaveFocus();
    await press("Tab");
    await expect.element(open).toHaveFocus();
    await press("Escape");
    await expect.element(confirmation).not.toBeInTheDocument();
    await expect.element(link).toHaveFocus();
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

  it("moves a sent question to the top and keeps its answer there to read from its start", async () => {
    const { api, lesson } = lessonWithTutor();
    const stream = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(stream.response));

    api.questions = Array.from({ length: 8 }, (_, index) =>
      api.question({
        answer: `Saved explanation ${index}: ${TUTOR_ANSWER}`,
        question: `Saved question ${index}`,
        status: "completed",
      }),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    const log = sheet.getByRole("log", { name: "Questions about this lesson" });
    await ask(sheet, "Stream this answer.");

    for (const chunk of [
      "Starting the explanation. ",
      "This adds enough detail for the answer to grow naturally. ".repeat(25),
      "The next idea builds on the previous one. ".repeat(25),
      "STREAM_FINAL_TAIL",
    ]) {
      stream.write(chunk);
      // oxlint-disable-next-line no-await-in-loop -- Each part shows before the next arrives.
      await expect.poll(() => log.element().textContent).toContain(chunk.trim());
    }

    stream.finish();
    stream.close();

    await expect.element(log.getByText("Stream this answer.")).toBeInViewport({ ratio: 1 });
    await expect.element(log.getByText("Saved question 7")).not.toBeInViewport();
    expect(distanceFromBottom(log)).toBeGreaterThan(48);
  });

  it("keeps a learner reading back in place when the question they sent is saved", async () => {
    const { api, lesson } = lessonWithTutor();
    const saveQuestion = api.hold("create");

    api.questions = Array.from({ length: 8 }, (_, index) =>
      api.question({
        answer: `Earlier explanation ${index}: ${TUTOR_ANSWER}`,
        question: `Earlier question ${index}`,
        status: "completed",
      }),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    const log = sheet.getByRole("log", { name: "Questions about this lesson" });
    await ask(sheet, "Save this while I read back.");

    await userEvent.wheel(log, { delta: { y: -10_000 } });
    await expect.poll(() => log.element().scrollTop).toBe(0);

    await saveQuestion();
    await expect.element(log.getByText(TUTOR_ANSWER).last()).toBeInTheDocument();
    expect(log.element().scrollTop).toBe(0);
  });

  it("keeps the learner's place when earlier questions load above it", async () => {
    const { api, lesson } = lessonWithTutor({ pageSize: 3 });

    api.questions = Array.from({ length: 9 }, (_, index) =>
      api.question({
        answer: `Earlier explanation ${index}: ${TUTOR_ANSWER.repeat(6)}`,
        question: `Earlier question ${index}`,
        status: "completed",
      }),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    const log = sheet.getByRole("log", { name: "Questions about this lesson" });
    await userEvent.wheel(log, { delta: { y: -10_000 } });

    const firstShown = log.getByText("Earlier question 6", { exact: true });
    await expect.element(firstShown).toBeInViewport();
    const turn = firstShown.element().closest("[data-slot=message-scroller-item]");
    const shownAt = () => turn?.getBoundingClientRect().top;
    const before = shownAt() ?? 0;
    await sheet.getByRole("button", { name: "Load earlier questions" }).click();

    await expect.element(log.getByText("Earlier question 3", { exact: true })).toBeInTheDocument();
    await expect.poll(shownAt).toBeCloseTo(before, -1);
  });

  it("doesn't move a learner who scrolls up while an answer streams", async () => {
    await atViewport(PHONE, async () => {
      const { api, lesson } = lessonWithTutor();
      const stream = tutorAnswerStream();
      api.next("answer", () => Promise.resolve(stream.response));

      api.questions = Array.from({ length: 8 }, (_, index) =>
        api.question({
          answer: `Earlier explanation ${index}: ${TUTOR_ANSWER}`,
          question: `Earlier question ${index}`,
          status: "completed",
        }),
      );

      playLesson({ lesson });
      const sheet = await openTutor();
      const log = sheet.getByRole("log", { name: "Questions about this lesson" });
      await ask(sheet, "Let me read while this streams.");

      stream.write("STREAM_STARTED");
      await expect.poll(() => log.element().textContent).toContain("STREAM_STARTED");
      await userEvent.wheel(log, { delta: { y: -10_000 } });
      await expect.poll(() => log.element().scrollTop).toBe(0);

      for (const chunk of [
        " A deliberately long streamed explanation continues here.".repeat(30),
        "More grounded detail arrives after the learner scrolls away.".repeat(30),
        "STREAM_FINISHED",
      ]) {
        stream.write(chunk);
        // oxlint-disable-next-line no-await-in-loop -- Each part shows before the next arrives.
        await expect.poll(() => log.element().textContent).toContain(chunk.trim());
      }

      stream.finish();
      stream.close();
      expect(log.element().scrollTop).toBe(0);
    });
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
    await expect.element(sheet.getByText("We couldn't finish this answer.")).toBeVisible();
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

  it("doesn't restart an answer when an older manual check arrives after a poll finished it", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    const running = api.question({
      question: "A question being answered elsewhere",
      status: "running",
    });

    api.questions = [running];
    playLesson({ lesson });

    const sheet = await openTutor();
    const releaseCheck = api.hold("question");
    await checkAgain(sheet);
    await expect.poll(() => api.requests.question).toBe(1);

    api.complete(running.id);
    await vi.advanceTimersByTimeAsync(FIRST_POLL_MS);
    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();

    await releaseCheck();
    expect(sheet.getByText("Thinking…").query()).toBeNull();
    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();
    expect(api.requests.question).toBe(2);
    expect(api.requests.answer).toBe(0);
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

  it("offers a subscription when a manual check loses access to questions", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    api.questions = [
      api.question({ question: "Please check this answer manually.", status: "running" }),
    ];

    api.fail("question", 402);
    playLesson({ lesson });

    const sheet = await openTutor();
    await checkAgain(sheet);
    await expect.element(sheet.getByText("Asking questions needs a subscription")).toBeVisible();
    await expect.element(sheet.getByRole("link", { name: "Subscribe" })).toBeVisible();
    expect(api.requests.answer).toBe(0);
    expect(api.requests.question).toBe(1);
  });

  it("checks an interrupted answer before retrying an older failure", async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor();

    const running = api.question({
      question: "Please reclaim this interrupted question first.",
      status: "running",
    });

    api.questions = [
      api.question({ question: "Please retry this older failed question.", status: "failed" }),
      running,
    ];

    api.next("question", (serve) => {
      api.complete(running.id);
      return serve();
    });

    playLesson({ lesson });
    const sheet = await openTutor();
    const retry = sheet.getByRole("button", { name: "Try again" });

    await expect.element(retry).toBeDisabled();
    await checkAgain(sheet);
    await expectCount(sheet.getByText(TUTOR_ANSWER), 1);
    await expect.element(retry).toBeEnabled();

    await retry.click();
    await expectCount(sheet.getByText(TUTOR_ANSWER), 2);
    expect(api.requests.answer).toBe(1);
    expect(api.requests.question).toBe(1);
  });
});

describe("tutor history", () => {
  beforeEach(showDrawerSize);
  afterEach(restoreViewport);

  it("refreshes saved questions whenever the sheet is reopened", async () => {
    const { api, lesson } = lessonWithTutor();

    const mine = api.question({
      answer: TUTOR_ANSWER,
      question: "A question from this tab.",
      status: "completed",
    });

    api.questions = [mine];
    playLesson({ lesson });
    const sheet = await openTutor();
    await expect.element(sheet.getByText(mine.question)).toBeVisible();
    await press("Escape");

    const remote = api.question({
      answer: "An answer created in another client.",
      question: "A question from another client.",
      status: "completed",
    });

    api.questions = [...api.questions, remote];
    await openTutor();
    await expect.element(sheet.getByText(remote.question)).toBeVisible();
    await expect.element(sheet.getByText(remote.answer ?? "")).toBeVisible();
    expect(api.requests.thread).toBe(2);
  });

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

  it("announces the first history load, then says the tutor is an AI", async () => {
    const { api, lesson } = lessonWithTutor();
    const releasePreload = api.hold("thread");
    playLesson({ lesson });

    const sheet = await openTutor();
    const loading = sheet.getByRole("status");
    await expect.element(loading).toBeVisible();
    await expect.element(loading).toHaveTextContent("Loading questions…");
    expect(api.requests.thread).toBe(1);

    await releasePreload();
    await expect.element(loading).not.toBeInTheDocument();

    await expect
      .element(sheet.getByText(/is an AI study buddy and can make mistakes\./u))
      .toBeVisible();

    expect(api.requests.thread).toBe(1);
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

  it("loads earlier questions without dropping the latest page", async () => {
    const { api, lesson } = lessonWithTutor({ pageSize: 2 });

    api.questions = ["Oldest", "Middle", "Latest"].map((name) =>
      api.question({
        answer: `${name} saved answer`,
        question: `${name} saved question`,
        status: "completed",
      }),
    );

    playLesson({ lesson });
    const sheet = await openTutor();
    const loadEarlier = sheet.getByRole("button", { name: "Load earlier questions" });
    const oldest = sheet.getByText("Oldest saved question", { exact: true });

    await expect.element(oldest).not.toBeInTheDocument();
    await expect.element(sheet.getByText("Middle saved question", { exact: true })).toBeVisible();
    await expect.element(sheet.getByText("Latest saved question", { exact: true })).toBeVisible();
    await loadEarlier.click();

    await expect.element(oldest).toBeVisible();
    await expect.element(sheet.getByText("Middle saved question", { exact: true })).toBeVisible();
    await expect.element(sheet.getByText("Latest saved question", { exact: true })).toBeVisible();
    await expect.element(loadEarlier).not.toBeInTheDocument();

    await press("Escape");
    const releaseRefresh = api.hold("thread");
    await openTutor();
    await releaseRefresh();
    expect(api.requests.thread).toBe(3);
    await expect.element(oldest).toBeVisible();
    await expect.element(loadEarlier).not.toBeInTheDocument();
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

  it("offers earlier questions when the latest page waits for the screen's check", async () => {
    const { api, lesson } = lessonWithTutor({ pageSize: 1 });

    const hint = api.question({
      answer: "Think about what the cloud maps.",
      question: "Any hint?",
      status: "completed",
    });

    api.questions = [
      hint,
      {
        ...api.question({
          answer: "The right answer is where the electron is most likely to be found.",
          question: "Why isn't it the size?",
          status: "completed",
        }),
        context: { kind: "answer", stepId: lesson.steps[0]?.id ?? null, stepNumber: 1 },
      },
    ];

    playLesson({ lesson });

    const sheet = await openTutor();
    await sheet.getByRole("button", { name: "Load earlier questions" }).click();
    await expect.element(sheet.getByText(hint.question)).toBeVisible();
    await expect.element(sheet.getByText("Why isn't it the size?")).not.toBeInTheDocument();
  });

  it("shows saved history on a phone without moving focus into the composer", async () => {
    await atViewport(PHONE, async () => {
      const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });

      const saved = api.question({
        answer: `https://example.test/${"answer".repeat(100)}`,
        question: `https://example.test/${"question".repeat(80)}`,
        status: "completed",
      });

      api.questions = [saved];
      playLesson({ lesson });
      const sheet = await openTutor();

      await expect.element(sheet.getByText(saved.question)).toBeVisible();
      await expect.element(sheet.getByText(saved.answer ?? "")).toBeVisible();
      await expect.element(sheet.getByRole("button", { name: "Close questions" })).toBeVisible();
      await expect.element(composer(sheet)).not.toHaveFocus();
    });
  });
});

describe("the learner's buddy", () => {
  beforeEach(showDrawerSize);
  afterEach(restoreViewport);

  it("answers in the sheet by face and name, with what to ask under the name", async () => {
    const { lesson } = lessonWithTutor();
    playLesson({ lesson });

    const sheet = await openTutor();
    const description = sheet.getByText("Ask about this screen");
    await expect.element(description).toBeVisible();
    await expect.element(sheet.getByPlaceholder(/^Ask /u)).toBeVisible();

    const name = sheet.getByRole("heading", { name: "Pip" }).element().getBoundingClientRect();
    const under = description.element().getBoundingClientRect();
    expect(under.top).toBeGreaterThanOrEqual(name.bottom - 1);
    expect(under.left).toBeCloseTo(name.left, 0);
  });

  it("answers as the default buddy before the learner picks one", async () => {
    const lesson = buildLesson([teachingStep("check")]);
    stubTutorApi({ lesson });
    renderLessonPlayer({ lesson, tutor: buildTutor({}, { buddy: null }) });

    await page.getByRole("button", { name: "Ask Zu" }).click();

    await expect
      .element(page.getByRole("dialog").getByRole("heading", { name: "Zu" }))
      .toBeVisible();

    const face = page
      .getByRole("dialog")
      .element()
      .querySelector<SVGSVGElement>('[data-buddy="zu"]');

    expect(face?.dataset.energy).toBe("awake");
  });

  it("asks for a simpler or a deeper explanation in one tap", async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    api.next("answer", () => Promise.resolve(tutorAnswerResponse(TUTOR_ANSWER)));
    playLesson({ lesson });

    const sheet = await openTutor();
    await expect.element(sheet.getByRole("button", { name: "I want to go deeper" })).toBeVisible();
    await sheet.getByRole("button", { name: "Explain it more simply" }).click();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();

    expect(api.inputs[0]).toMatchObject({
      question: "Explain it more simply",
      suggestion: "simpler",
    });
  });

  it('explains the screen more simply in one tap on "I didn\'t get this"', async () => {
    const reading = teachingStep("explanation");
    const { api, lesson } = lessonWithTutor({ steps: [reading] });
    api.next("answer", () => Promise.resolve(tutorAnswerResponse(TUTOR_ANSWER)));
    playLesson({ lesson });

    await page.getByRole("button", { name: "I didn't get this" }).click();
    await expect.element(page.getByRole("dialog").getByText(TUTOR_ANSWER)).toBeVisible();

    expect(api.inputs).toStrictEqual([
      expect.objectContaining({
        context: expect.objectContaining({ kind: "step", stepId: reading.id }),
        question: "Explain it more simply",
        suggestion: "simpler",
      }),
    ]);
  });

  it("leaves out \"I didn't get this\" for a guest, who can't ask the buddy", async () => {
    const { lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    renderLessonPlayer({ lesson, tutor: { ...buildTutor(), canAsk: false } });

    await expect
      .element(page.getByRole("heading", { name: "A cloud, not a little ball" }))
      .toBeVisible();

    await expect
      .element(page.getByRole("button", { name: "I didn't get this" }))
      .not.toBeInTheDocument();
  });

  it("shows a tapped suggestion as sent, with the buddy thinking, before the server saves it", async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    const saveQuestion = api.hold("create");
    playLesson({ lesson });

    const sheet = await openTutor();
    await sheet.getByRole("button", { name: "Explain it more simply" }).click();

    const turn = sheet.getByRole("article", { name: "Your question" });
    await expect.element(turn).toMatchTextContent(/Explain it more simply.*Thinking…/u);

    await expect
      .element(sheet.getByRole("list", { name: "Suggested questions" }))
      .not.toBeInTheDocument();

    await expectAccessibleScreen("tutor sending a suggestion");

    await saveQuestion();
    await expect.element(turn).toMatchTextContent(TUTOR_ANSWER);
    expect(api.requests.create).toBe(1);
  });

  it("holds back the suggestions until a lost suggestion is sent again", async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });

    api.next("create", async (serve) => {
      await serve();
      throw connectionLost();
    });

    playLesson({ lesson });
    const sheet = await openTutor();
    await sheet.getByRole("button", { name: "Explain it more simply" }).click();

    await expect
      .element(sheet.getByRole("alert"))
      .toHaveTextContent("We couldn't send your last question. Try again.");

    await expect
      .element(sheet.getByRole("list", { name: "Suggested questions" }))
      .not.toBeInTheDocument();

    await sheet.getByRole("button", { name: "Retry last question" }).click();
    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();

    expect(api.inputs.map(({ question, requestId }) => ({ question, requestId }))).toStrictEqual([
      { question: "Explain it more simply", requestId: api.inputs[0]?.requestId },
      { question: "Explain it more simply", requestId: api.inputs[0]?.requestId },
    ]);
  });

  it("words the lesson's suggestions as the server sent them, in the lesson's language", async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    api.next("answer", () => Promise.resolve(tutorAnswerResponse(TUTOR_ANSWER)));

    const suggestions = [
      { id: "simpler" as const, label: "Explique de um jeito mais simples" },
      { id: "deeper" as const, label: "Quero ir mais a fundo" },
      { id: "example" as const, label: "Me dê outro exemplo" },
    ];

    renderLessonPlayer({ lesson, tutor: buildTutor({}, { suggestions }) });

    const sheet = await openTutor();

    await expect
      .element(sheet.getByRole("button", { name: "Quero ir mais a fundo" }))
      .toBeVisible();

    await sheet.getByRole("button", { name: "Me dê outro exemplo" }).click();

    await expect.element(sheet.getByText(TUTOR_ANSWER)).toBeVisible();

    expect(api.inputs[0]).toMatchObject({ question: "Me dê outro exemplo", suggestion: "example" });
  });

  it("offers the buddy's help after two misses on the same idea, with the question ready", async () => {
    const { lesson } = lessonWithTutor({
      steps: [teachingStep("explanation"), teachingStep("check"), teachingStep("check")],
    });

    playLesson({ lesson });
    await page.getByRole("button", { name: /^Continue/u }).click();

    const tricky = page.getByText("This one is tricky. Pip can explain it another way.");

    await page.getByRole("radio", { name: "The electron's exact path" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();
    await expect.element(page.getByText("Not quite")).toBeVisible();
    await expect.element(tricky).not.toBeInTheDocument();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await page.getByRole("radio", { name: "The electron's exact path" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();
    await expect.element(tricky).toBeVisible();

    await page.getByRole("button", { name: "Ask Pip" }).first().click();
    const sheet = page.getByRole("dialog");
    await expect.element(composer(sheet)).toHaveValue("Explain it more simply");
    await expect.element(sheet.getByText("Ask about your answer")).toBeVisible();
    await expect.element(tricky).not.toBeInTheDocument();
  });

  it("keeps the help offer in the open buddy panel after two misses", async () => {
    await atViewport({ height: 900, width: 1440 }, async () => {
      const { lesson } = lessonWithTutor({
        steps: [teachingStep("explanation"), teachingStep("check"), teachingStep("check")],
      });

      playLesson({ lesson });
      await page.getByRole("button", { name: /^Continue/u }).click();
      await page.getByRole("radio", { name: "The electron's exact path" }).click();
      await page.getByRole("button", { name: /^Check/u }).click();
      await page.getByRole("button", { name: /^Continue/u }).click();
      await page.getByRole("radio", { name: "The electron's exact path" }).click();
      await page.getByRole("button", { name: /^Check/u }).click();

      await expect
        .element(lessonAside().getByRole("list", { name: "Suggested questions" }))
        .toBeVisible();

      expect(
        page.getByText("This one is tricky. Pip can explain it another way.").query(),
      ).toBeNull();
    });
  });

  it("keeps the bar's buddy button the same size after a miss on a phone", async () => {
    await atViewport(PHONE, async () => {
      const { lesson } = lessonWithTutor();
      playLesson({ lesson });

      const buddy = page.getByRole("button", { name: "Ask Pip" });
      await expect.element(buddy).toHaveTextContent("Ask");
      const before = buddy.element().getBoundingClientRect();

      await page.getByRole("radio", { name: "The electron's size" }).click();
      await page.getByRole("button", { name: /^Check/u }).click();
      await expect.element(page.getByText("Not quite")).toBeVisible();

      await expect.element(buddy).toHaveTextContent("Ask");
      const after = buddy.element().getBoundingClientRect();
      expect([after.width, after.height]).toStrictEqual([before.width, before.height]);
    });
  });

  it("names the buddy once on a phone when it offers help", async () => {
    await atViewport(PHONE, async () => {
      const { lesson } = lessonWithTutor({
        steps: [teachingStep("explanation"), teachingStep("check"), teachingStep("check")],
      });

      playLesson({ lesson });
      await page.getByRole("button", { name: /^Continue/u }).click();

      const namedAsks = page.getByText("Ask Pip", { exact: true });

      await page.getByRole("radio", { name: "The electron's exact path" }).click();
      await page.getByRole("button", { name: /^Check/u }).click();
      await expect.element(page.getByText("Not quite")).toBeVisible();
      await expectCount(namedAsks, 0);
      await page.getByRole("button", { name: /^Continue/u }).click();

      await page.getByRole("radio", { name: "The electron's exact path" }).click();
      await page.getByRole("button", { name: /^Check/u }).click();

      await expect
        .element(page.getByText("This one is tricky. Pip can explain it another way."))
        .toBeVisible();

      await expectCount(namedAsks, 1);
      await expect.element(page.getByRole("button", { name: "Ask Pip" }).last()).toBeVisible();
    });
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

const NEXT_TO = 32;

async function expectRightAbove({ above, below }: { above: Locator; below: Locator }) {
  await expect.element(above).toBeVisible();
  await expect.element(below).toBeVisible();

  const gap =
    below.element().getBoundingClientRect().top - above.element().getBoundingClientRect().bottom;

  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThanOrEqual(NEXT_TO);
}

function asideSuggestions() {
  return lessonAside().getByRole("list", { name: "Suggested questions" });
}

/** As in the sheet: the buddy, what it is, then what to ask. */
function expectSuggestionsUnder(intro: Locator) {
  return expectRightAbove({ above: intro, below: asideSuggestions() });
}

function expectSuggestionsAbove(input: Locator) {
  return expectRightAbove({ above: asideSuggestions(), below: input });
}

async function askFromAside() {
  await asideComposer().fill("Why does the cloud show chances?");
  await press("Enter");
  await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();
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
  it.each([
    { buddy: "closed", setUp: async () => {} },
    { buddy: "open", setUp: askFromAside },
  ])(
    "gives the aside to the host's own panel at the lesson's end, with the buddy $buddy before it",
    async ({ setUp }) => {
      const { lesson } = lessonWithTutor();

      renderLessonPlayer({
        lesson,
        slots: {
          completion: () => (
            <>
              <TaskAsideContent>
                <h2>Today</h2>
              </TaskAsideContent>
              <h1>Block done</h1>
            </>
          ),
        },
        tutor: buildTutor(),
      });

      await setUp();

      await page
        .getByRole("radio", { name: "Where the electron is most likely to be found" })
        .click();

      await page.getByRole("button", { name: /^Check/u }).click();
      await page.getByRole("button", { name: /^Continue/u }).click();

      await expect.element(page.getByRole("heading", { name: "Block done" })).toBeVisible();
      await expect.element(page.getByRole("heading", { name: "Today" })).toBeVisible();
      await expect.element(page.getByText("Pip is an AI study buddy")).not.toBeInTheDocument();

      await expect
        .element(page.getByRole("textbox", { name: /^Ask Pip/u }))
        .not.toBeInTheDocument();

      await expect.element(dockedConversation()).not.toBeInTheDocument();
    },
  );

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

  it("names the aside's composer for what the learner asks about: the screen, then their answer", async () => {
    const { lesson } = lessonWithTutor();
    playLesson({ lesson });

    await expect
      .element(lessonAside().getByRole("textbox", { name: "Ask Pip about this screen" }))
      .toBeVisible();

    await page.getByRole("radio", { name: "The electron's size" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect
      .element(lessonAside().getByRole("textbox", { name: "Ask Pip about your answer" }))
      .toBeVisible();
  });

  it("introduces the buddy while the aside holds nothing else, then gives it to the recap", async () => {
    const { lesson } = lessonWithTutor({
      steps: [teachingStep("explanation"), teachingStep("check")],
    });

    playLesson({ lesson });
    const intro = lessonAside().getByText("Pip is an AI study buddy and can make mistakes.");
    const suggestions = lessonAside().getByRole("list", { name: "Suggested questions" });
    await expect.element(intro).toBeVisible();
    await expectCount(suggestions, 1);
    await expectSuggestionsUnder(intro);

    await page.getByRole("button", { name: /^Continue/u }).click();
    await expect.element(lessonAside().getByText("From the lesson")).toBeVisible();
    await expect.element(intro).not.toBeVisible();

    await page.getByRole("radio", { name: "The electron's size" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();
    await expectCount(suggestions, 1);
    await expectSuggestionsAbove(asideComposer());
  });

  it("keeps the aside's empty state when the limit refuses a question, since nothing was saved", async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    const question = "Why does the cloud show chances?";

    api.next("create", () =>
      Promise.resolve(
        Response.json(
          {
            error: {
              code: LESSON_PLAYER_ERROR_CODES.slowDown,
              details: { retryAfterSeconds: 30 },
              message: "Slow down",
            },
          },
          { status: 429 },
        ),
      ),
    );

    playLesson({ lesson });
    await asideComposer().fill(question);
    await press("Enter");

    await expect
      .element(lessonAside().getByRole("alert"))
      .toMatchTextContent(/Take a short break\. You can try again in 30 seconds\.$/u);

    await expect.element(dockedConversation()).not.toBeInTheDocument();
    await expect.element(asideComposer()).toHaveValue(question);

    const intro = lessonAside().getByText("Pip is an AI study buddy and can make mistakes.");
    await expect.element(intro).toBeVisible();
    await expectSuggestionsUnder(intro);
    expect(api.questions).toHaveLength(0);
  });

  it("offers the lesson's takes on a reading screen, one tap each", async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    playLesson({ lesson });

    const suggestions = lessonAside().getByRole("list", { name: "Suggested questions" });
    await expectCount(suggestions.getByRole("button"), 2);

    await expect
      .element(suggestions.getByRole("button", { name: "Give me another example" }))
      .toBeVisible();

    await suggestions.getByRole("button", { name: "I want to go deeper" }).click();
    await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();

    expect(api.inputs[0]).toMatchObject({ question: "I want to go deeper", suggestion: "deeper" });

    await dockedConversation().getByRole("button", { name: "From the lesson" }).click();
    await expect.element(suggestions).not.toBeInTheDocument();
  });

  it('leaves the simpler take out of the aside only on a screen whose "I didn\'t get this" asks it', async () => {
    const { lesson } = lessonWithTutor({
      steps: [
        contentStep("hook", { content: { text: "An electron isn't a ball.", variant: "text" } }),
        teachingStep("explanation"),
      ],
    });

    playLesson({ lesson });
    const suggestions = lessonAside().getByRole("list", { name: "Suggested questions" });
    const simpler = suggestions.getByRole("button", { name: "Explain it more simply" });
    const didntGetIt = page.getByRole("button", { name: "I didn't get this" });

    await expect.element(simpler).toBeVisible();
    await expect.element(didntGetIt).not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();
    await expect.element(didntGetIt).toBeVisible();
    await expect.element(simpler).not.toBeInTheDocument();

    await expect
      .element(suggestions.getByRole("button", { name: "I want to go deeper" }))
      .toBeVisible();
  });

  it("offers no suggestions beside the lesson while a question is still on its way", async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    const saveQuestion = api.hold("create");
    playLesson({ lesson });

    const suggestions = lessonAside().getByRole("list", { name: "Suggested questions" });
    await suggestions.getByRole("button", { name: "I want to go deeper" }).click();
    await dockedConversation().getByRole("button", { name: "From the lesson" }).click();
    await expect.element(suggestions).not.toBeInTheDocument();

    await saveQuestion();
    await expect.element(suggestions).not.toBeInTheDocument();
  });

  it("offers two questions to ask after a wrong answer, each sent with a tap", async () => {
    const { api, lesson } = lessonWithTutor();
    playLesson({ lesson });

    const suggestions = lessonAside().getByRole("list", { name: "Suggested questions" });

    await page.getByRole("radio", { name: "The electron's size" }).click();
    await expect.element(suggestions).not.toBeInTheDocument();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expectCount(suggestions.getByRole("button"), 2);
    await suggestions.getByRole("button", { name: "Walk me through this answer" }).click();

    await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();

    expect(api.inputs[0]).toMatchObject({
      context: { answer: { kind: "check", optionId: "size" }, kind: "answer" },
      question: "Walk me through this answer",
    });
  });

  it("offers no suggested questions after a miss once the learner asked about the screen", async () => {
    const { lesson } = lessonWithTutor();
    playLesson({ lesson });

    await asideComposer().fill("Why does the cloud show chances?");
    await press("Enter");
    await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();
    await dockedConversation().getByRole("button", { name: "From the lesson" }).click();

    await page.getByRole("radio", { name: "The electron's size" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();
    await expect.element(asideComposer()).toHaveAccessibleName("Ask Pip about your answer");

    await expect
      .element(lessonAside().getByRole("list", { name: "Suggested questions" }))
      .not.toBeInTheDocument();
  });

  it("opens a question coming back at the end fresh, its keys answering it", async () => {
    const { lesson } = lessonWithTutor();
    playLesson({ lesson });
    await missAndAskWhy();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect
      .element(page.getByRole("radio", { name: "The electron's size" }))
      .not.toBeChecked();

    await expect.element(dockedConversation()).not.toBeInTheDocument();

    await expect
      .element(lessonAside().getByRole("button", { name: "1 question" }))
      .not.toBeInTheDocument();

    await expect.element(asideComposer()).not.toHaveFocus();

    await press("2");

    await expect
      .element(page.getByRole("radio", { name: "Where the electron is most likely to be found" }))
      .toBeChecked();

    await press("Enter");
    await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

    await lessonAside().getByRole("button", { name: "1 question" }).click();
    await expect.element(dockedConversation().getByText(WHY_MISSED)).toBeVisible();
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

    const didntGetIt = page.getByRole("button", { name: "I didn't get this" });
    await didntGetIt.click();
    await expect.element(dockedConversation().getByText("Explain it more simply")).toBeVisible();

    await didntGetIt.click();
    await expect.element(asideComposer()).toHaveValue("Explain it more simply");

    await saveQuestion();
    expect(api.requests.create).toBe(1);
  });

  it('fills in the simpler suggestion when "I didn\'t get this" is tapped before an unanswered question has loaded', async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    const earlier = api.question({ question: "Why a cloud?", status: "failed" });
    api.questions = [earlier];

    api.next("create", (serve) =>
      api.questions.some(({ status }) => status !== "completed")
        ? Promise.resolve(Response.json({ error: "Unfinished question" }, { status: 409 }))
        : serve(),
    );

    const releasePreload = api.hold("thread");
    playLesson({ lesson });
    await expect.poll(() => api.requests.thread).toBe(1);

    await page.getByRole("button", { name: "I didn't get this" }).click();
    await expect.poll(() => api.requests.thread).toBe(2);
    await releasePreload();

    const conversation = dockedConversation();
    await expect.element(conversation.getByText(earlier.question)).toBeVisible();
    await expect.element(asideComposer()).toHaveValue("Explain it more simply");

    await conversation.getByRole("button", { name: "Try again" }).click();
    await expect.element(conversation.getByText(TUTOR_ANSWER)).toBeVisible();
    await asideComposer().click();
    await press("Enter");
    await expectCount(conversation.getByText(TUTOR_ANSWER), 2);

    expect(api.inputs.at(-1)).toMatchObject({
      question: "Explain it more simply",
      suggestion: "simpler",
    });
  });

  it('keeps "I didn\'t get this" in the composer when the conversation fails to refresh after the server turns it away', async () => {
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    api.questions = [api.question({ question: "Why a cloud?", status: "failed" })];
    const releasePreload = api.hold("thread");
    api.fail("thread", 503);
    api.fail("create", 409);
    playLesson({ lesson });
    await expect.poll(() => api.requests.thread).toBe(1);

    await page.getByRole("button", { name: "I didn't get this" }).click();
    await expect.poll(() => api.requests.thread).toBe(2);
    await releasePreload();

    await expect.element(asideComposer()).toHaveValue("Explain it more simply");
  });

  it('leaves the composer empty once "I didn\'t get this" is taken while its answer is checked', async () => {
    freezeClock();
    const { api, lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    const preloadReads = Promise.withResolvers<null>();

    api.next("thread", async (serve) => {
      await preloadReads.promise;
      return serve();
    });

    const releaseCreate = api.hold("create");
    playLesson({ lesson });
    await expect.poll(() => api.requests.thread).toBe(1);

    await page.getByRole("button", { name: "I didn't get this" }).click();
    await expect.poll(() => api.questions).toHaveLength(1);
    preloadReads.resolve(null);
    const asked = dockedConversation().getByText("Explain it more simply").first();
    await expect.element(asked).toBeVisible();
    await nextFrames();
    await vi.advanceTimersByTimeAsync(FIRST_POLL_MS);
    await expect.poll(() => api.requests.question).toBe(1);

    await releaseCreate();
    await expect.element(dockedConversation().getByText(TUTOR_ANSWER)).toBeVisible();
    await expect.element(asideComposer()).toHaveValue("");
  });
});

describe("explanation help at every layout", () => {
  it.each([null, "es"] as const)(
    "keeps a phone ask entry with target language %s",
    async (targetLanguage) => {
      await atViewport(PHONE, async () => {
        const lesson = buildLesson([teachingStep("explanation")], { targetLanguage });
        stubTutorApi({ lesson });
        playLesson({ lesson });
        await expect.element(page.getByRole("button", { name: "Ask Pip" })).toBeVisible();
        await page.getByRole("button", { name: "Ask Pip" }).click();

        await expect
          .element(page.getByRole("dialog").getByRole("textbox", { name: "Ask a question" }))
          .toBeVisible();
      });
    },
  );

  it("keeps one ask beside a wide explanation", async () => {
    const { lesson } = lessonWithTutor({ steps: [teachingStep("explanation")] });
    playLesson({ lesson });
    await expect.element(asideComposer()).toBeVisible();
    expect(page.getByRole("button", { name: "Ask Pip" }).query()).toBeNull();
  });
});

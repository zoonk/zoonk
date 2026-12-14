import {
  LESSON_QUESTION_PLAN_CHANGE_PART,
  LESSON_QUESTION_REPLACED_CHANGES_PART,
  LESSON_QUESTION_SAVED_ANSWER_PART,
  LESSON_QUESTION_TOOL_OFFER_PART,
} from "@zoonk/core/lesson-questions/contract";
import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { type ReactNode, useState, useTransition } from "react";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "../_test-utils/render";
import { TUTOR_ANSWER, stubTutorApi, tutorAnswerStream } from "../_test-utils/tutor-api";
import { buildTutor } from "../_test-utils/tutor-config";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";
import { TutorConversation } from "../questions/tutor-conversation";
import { type LessonQuestionThreadPage } from "../questions/use-lesson-question-sessions";

const FIRST_POLL_MS = 1200;

const PROPOSED_CHANGE: PlanChangeView = {
  canApply: true,
  canUndo: false,
  createdAt: "2026-10-06T12:00:00.000Z",
  effect: null,
  examDocument: "notice",
  id: "01a11014-0000-7000-8000-000000000001",
  kind: "edited",
  lessonsKnown: 0,
  officialDate: null,
  operations: [{ areas: ["Redação"], kind: "skipAreas" }],
  quote: "quote",
  reason: "Saturdays are off.",
  source: "planEdit",
  status: "proposed",
};

const OFFERED_CALL: TutorToolOffer = {
  call: {
    character: { name: "Ana", role: "recruiter" },
    defaultMinutes: 2,
    limit: null,
    minutes: [1, 2, 3, 5],
    paused: false,
    plusMinutes: [],
  },
  chapterId: "01a11014-0000-7000-8000-000000000002",
  goalId: "01a11014-0000-7000-8000-00000000000a",
  kind: "conversationCall",
  unitTitle: "Talking about your projects",
};

function renderConversation({
  beside,
  draft,
  initialThread,
  openBlock,
}: {
  beside?: ReactNode;
  draft?: string;
  initialThread?: LessonQuestionThreadPage;
  openBlock?: (blockId: string) => Promise<boolean | "changed">;
} = {}) {
  const conversation = (
    <TutorConversation
      composerLabel="Message Zu"
      conversationId="01a11014-0000-7000-8000-0000000000c1"
      draft={draft}
      goalId="01a11014-0000-7000-8000-00000000000a"
      greeting="Hi! I'm Zu."
      identity={{ avatar: null, buddy: null, figure: null, name: "Zu" }}
      placeholder="Message Zu"
      renderPlanChange={({ change }) => <p data-status={change.status}>Card: {change.reason}</p>}
      renderToolOffer={(offer) => (
        <p>Tool: {offer.kind === "mockExam" ? offer.access : offer.kind}</p>
      )}
      suggestions={[]}
      thread={initialThread ?? null}
      tutor={buildTutor(openBlock ? { appLinks: { openBlock } } : {})}
    />
  );

  render(conversation);

  if (beside) {
    render(beside);
  }
}

/** Stands for the app's router, whose navigations are transitions. */
function AppNavigation() {
  const [shown, setShown] = useState("Buddy");
  const [, startTransition] = useTransition();

  return (
    <button onClick={() => startTransition(() => setShown("Statistics"))} type="button">
      Showing {shown}
    </button>
  );
}

const BLOCK_ID = "01a11014-0000-7000-8000-00000000000b";

async function ask(question: string) {
  const composer = page.getByRole("textbox", { name: "Message Zu" });

  await expect.element(composer).toBeEnabled();

  await composer.fill(question);
  await userEvent.keyboard("{Enter}");
}

describe("the buddy's conversation", () => {
  it("puts a question brought from search in the composer: only the learner's own send asks it", async () => {
    const api = stubTutorApi({ lesson: buildLesson([teachingStep("check")]) });
    const question = "Why do two discounts in a row not add up?";

    renderConversation({ draft: question });

    const composer = page.getByRole("textbox", { name: "Message Zu" });

    await expect.element(composer).toBeEnabled();
    await expect.element(composer).toHaveValue(question);
    expect(api.inputs).toStrictEqual([]);

    await composer.click();
    await userEvent.keyboard("{Enter}");

    await expect.element(page.getByText(TUTOR_ANSWER)).toBeVisible();
    expect(api.inputs.map((input) => input.question)).toStrictEqual([question]);
  });

  it("shows a question as sent at once, and puts it back in the composer when it doesn't go through", async () => {
    const api = stubTutorApi({ lesson: buildLesson([teachingStep("check")]) });
    const connectionDrops = Promise.withResolvers<null>();
    const question = "Why do I study fractions first?";

    api.next("create", async () => {
      await connectionDrops.promise;
      throw new TypeError("Failed to fetch");
    });

    renderConversation();
    await ask(question);

    const composer = page.getByRole("textbox", { name: "Message Zu" });
    const turn = page.getByRole("article", { name: "Your question" });

    await expect.element(turn).toMatchTextContent(`${question}ZuThinking…`);
    await expect.element(composer).toHaveValue("");

    connectionDrops.resolve(null);

    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent("We couldn't send your last question. Try again.");

    await expect.element(turn).not.toBeInTheDocument();
    await expect.element(composer).toHaveValue(question);
  });

  it("tells the days apart in the device's zone", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 0, 1, 12));

    onTestFinished(() => {
      vi.useRealTimers();
    });

    const api = stubTutorApi({});

    const turn = (question: string, createdAt: Date) => ({
      ...api.question({ answer: TUTOR_ANSWER, question, status: "completed" }),
      createdAt: createdAt.toISOString(),
    });

    api.questions = [
      turn("What is a share?", new Date(2026, 11, 30, 23, 30)),
      turn("What is a bond?", new Date(2026, 11, 31, 1)),
      turn("What is a fund?", new Date(2027, 0, 1, 0, 30)),
    ];

    renderConversation({
      initialThread: { hasMore: false, nextCursor: null, questions: api.questions },
    });

    await expect.element(page.getByText("What is a fund?")).toBeVisible();
    await expect.element(page.getByText("Wednesday, December 30, 2026")).toBeVisible();
    await expect.element(page.getByText("Yesterday", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Today", { exact: true })).toBeVisible();
  });

  it("says an earlier card was replaced when a newer answer changes the same thing", async () => {
    const api = stubTutorApi({ lesson: buildLesson([teachingStep("check")]) });
    const first = tutorAnswerStream();
    const second = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(first.response));
    api.next("answer", () => Promise.resolve(second.response));

    renderConversation();
    await ask("No studying on Saturdays");

    first.write("Sure: tap Apply to free your Saturdays.");
    first.part(LESSON_QUESTION_PLAN_CHANGE_PART, PROPOSED_CHANGE);
    first.finish();
    first.close();

    const saturdays = page.getByText("Card: Saturdays are off.");

    await expect.element(saturdays).toHaveAttribute("data-status", "proposed");

    await ask("Actually, Sundays off instead");

    second.write("Done: tap Apply to free your Sundays.");

    second.part(LESSON_QUESTION_PLAN_CHANGE_PART, {
      ...PROPOSED_CHANGE,
      id: "01a11014-0000-7000-8000-000000000003",
      operations: [{ areas: ["Essay"], kind: "skipAreas" }],
      reason: "Sundays are off.",
    });

    second.part(LESSON_QUESTION_REPLACED_CHANGES_PART, { ids: [PROPOSED_CHANGE.id] });
    second.finish();
    second.close();

    await expect
      .element(page.getByText("Card: Sundays are off."))
      .toHaveAttribute("data-status", "proposed");

    await expect.element(saturdays).toHaveAttribute("data-status", "replaced");
  });

  it("refreshes a saved offer on return without replacing a draft or losing earlier turns", async () => {
    const api = stubTutorApi({ pageSize: 1 });

    const question = {
      ...api.question({
        answer: "Choose a mock.",
        question: "Can I practice?",
        status: "completed",
      }),
      context: { kind: "plan" as const },
    };

    const mock = (access: "open" | "plusRequired") => ({
      ...question,
      toolOffer: { access, goalId: OFFERED_CALL.goalId, kind: "mockExam" as const, subjects: [] },
    });

    const last = {
      ...api.question({ answer: "Tomorrow.", question: "When?", status: "completed" }),
      context: { kind: "plan" as const },
    };

    api.questions = [mock("plusRequired"), last];

    renderConversation({
      initialThread: { hasMore: true, nextCursor: last.id, questions: [last] },
    });

    await page.getByRole("button", { name: "Load earlier messages" }).click();

    await expect.element(page.getByText("Tool: plusRequired")).toBeVisible();

    const composer = page.getByRole("textbox", { name: "Message Zu" });
    await composer.fill("What about math?");
    api.questions = [mock("open"), last];
    document.dispatchEvent(new Event("visibilitychange"));

    await expect.element(page.getByText("Tool: open")).toBeVisible();
    await expect.element(composer).toHaveValue("What about math?");

    api.questions = [mock("plusRequired"), last];
    document.dispatchEvent(new Event("visibilitychange"));

    await expect.element(page.getByText("Tool: plusRequired")).toBeVisible();
  });

  it("shows an app tool the answer offered under its words", async () => {
    const api = stubTutorApi({ lesson: buildLesson([teachingStep("check")]) });
    const stream = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(stream.response));

    renderConversation();
    await ask("Quero treinar uma entrevista falando");

    stream.write("Toque abaixo para uma ligação curta, em voz alta.");
    stream.part(LESSON_QUESTION_TOOL_OFFER_PART, OFFERED_CALL);

    await expect.element(page.getByText("Tool: conversationCall")).toBeVisible();

    stream.finish();
    stream.close();

    await expect.element(page.getByText("Thinking…")).not.toBeInTheDocument();
    await expect.element(page.getByText("Tool: conversationCall")).toBeVisible();
  });

  it("follows an answer whose stream dropped until it's done, without a reload", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    const api = stubTutorApi({ lesson: buildLesson([teachingStep("check")]) });

    api.next("answer", () => {
      api.questions = api.questions.map((question) => ({ ...question, status: "running" }));
      return Promise.reject(new TypeError("Failed to fetch"));
    });

    renderConversation();
    await ask("How many questions does the exam have?");

    await expect.element(page.getByText("Thinking…")).toBeVisible();

    await expect.element(page.getByRole("button", { name: "Check again" })).toBeVisible();
    await expect.poll(() => vi.getTimerCount()).toBeGreaterThan(0);

    const [asked] = api.questions;
    api.complete(asked?.id ?? "", "The notice says 80 questions.");

    await vi.advanceTimersByTimeAsync(FIRST_POLL_MS);

    await expect.element(page.getByText("The notice says 80 questions.")).toBeVisible();
    await expect.element(page.getByText("Thinking…")).not.toBeInTheDocument();
  });

  it("links the app only once the answer's saved text arrives, and opens a block as Today does", async () => {
    const api = stubTutorApi({ lesson: buildLesson([teachingStep("check")]) });
    const stream = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(stream.response));
    const openBlock = vi.fn(() => Promise.resolve(true));

    renderConversation({ openBlock });
    await ask("Which lesson first?");

    stream.write(
      `Start with [Atoms](/session?block=${BLOCK_ID}), not [this site](https://example.com).`,
    );

    await expect.element(page.getByText("this site", { exact: false })).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Atoms" })).not.toBeInTheDocument();

    stream.part(LESSON_QUESTION_SAVED_ANSWER_PART, {
      answer: `Start with [Atoms](/session?block=${BLOCK_ID}), not this site.`,
    });

    stream.finish();
    stream.close();

    const lesson = page.getByRole("link", { name: "Atoms" });

    await expect.element(lesson).toHaveAttribute("href", `/session?block=${BLOCK_ID}`);
    await expect.element(page.getByRole("link", { name: "this site" })).not.toBeInTheDocument();

    await lesson.click();

    expect(openBlock).toHaveBeenCalledExactlyOnceWith(BLOCK_ID);
  });

  it("opens a block link once at a time and says when it couldn't open", async () => {
    const api = stubTutorApi({ lesson: buildLesson([teachingStep("check")]) });
    const stream = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(stream.response));
    const firstOpen = Promise.withResolvers<boolean>();

    const openBlock = vi
      .fn<(blockId: string) => Promise<boolean>>()
      .mockReturnValueOnce(firstOpen.promise)
      .mockResolvedValueOnce(true);

    renderConversation({ openBlock });
    await ask("Which lesson first?");

    stream.part(LESSON_QUESTION_SAVED_ANSWER_PART, {
      answer: `Start with [Atoms](/session?block=${BLOCK_ID}).`,
    });

    stream.finish();
    stream.close();

    const lesson = page.getByRole("link", { name: "Atoms" });
    const failure = page.getByText("We couldn't open this step. Try again.");

    await lesson.click();

    await expect.element(lesson).toHaveAttribute("aria-busy", "true");

    await lesson.click();

    expect(openBlock).toHaveBeenCalledOnce();

    firstOpen.resolve(false);

    await expect.element(failure).toBeVisible();

    await lesson.click();

    await expect.element(failure).not.toBeInTheDocument();
    expect(openBlock).toHaveBeenCalledTimes(2);
  });

  it("lets the learner go elsewhere while a block link opens", async () => {
    const api = stubTutorApi({ lesson: buildLesson([teachingStep("check")]) });
    const stream = tutorAnswerStream();
    api.next("answer", () => Promise.resolve(stream.response));
    const opening = Promise.withResolvers<boolean>();

    renderConversation({ beside: <AppNavigation />, openBlock: () => opening.promise });
    await ask("Which lesson first?");

    stream.part(LESSON_QUESTION_SAVED_ANSWER_PART, {
      answer: `Start with [Atoms](/session?block=${BLOCK_ID}).`,
    });

    stream.finish();
    stream.close();

    await page.getByRole("link", { name: "Atoms" }).click();
    await page.getByRole("button", { name: "Showing Buddy" }).click();

    await expect.element(page.getByRole("button", { name: "Showing Statistics" })).toBeVisible();

    opening.resolve(true);
  });
});

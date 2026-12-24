import { serializeExerciseSteps } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { assert, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { expectCount } from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { chooseScreenOption } from "../_test-utils/screen-options";
import {
  type LessonPlayerAdapters,
  type PlayableLanguageStep,
} from "../lesson/lesson-player-types";
import { getPreviewEntry, previewLesson } from "../preview/preview-catalog";
import { buildLesson, localAdapters } from "../preview/preview-lesson";
import { replyTurn } from "../preview/preview-replies";
import { spokenAnswerStep } from "../preview/preview-steps";

const SENTENCE = "Quando pioveva l'autobus è arrivato";
const TRANSLATION = "Quando chovia, o ônibus chegou.";
const EXPLANATION = "Em italiano, o sujeito pode vir depois do verbo para dar ênfase.";

const RAINING = {
  audioUrl: null,
  distractors: ["piove", "treno"],
  explanation: EXPLANATION,
  id: crypto.randomUUID(),
  ordersPending: false,
  otherSentenceOrders: ["Quando pioveva è arrivato l'autobus"],
  otherTranslationOrders: ["O ônibus chegou quando chovia."],
  romanization: null,
  sentence: SENTENCE,
  translation: TRANSLATION,
  translationDistractors: ["trem"],
};

function sentenceStep(kind: "listening" | "reading", ordersPending = false): PlayableLanguageStep {
  const id = crypto.randomUUID();

  const sentence = {
    ...RAINING,
    ordersPending,
    otherSentenceOrders: ordersPending ? [] : RAINING.otherSentenceOrders,
    otherTranslationOrders: ordersPending ? [] : RAINING.otherTranslationOrders,
  };

  const [exercise] = serializeExerciseSteps({
    languages: { language: "pt", targetLanguage: "it" },
    resources: {
      distractorWords: [],
      lessonSentences: [sentence],
      lessonWords: [],
      sentenceWords: [],
    },
    steps: [{ content: {}, id, kind, position: 0, sentence, word: null }],
  });

  if (!exercise) {
    throw new Error(`The ${kind} exercise didn't serialize`);
  }

  return { exercise, id, kind, position: 0, skillId: null, wordHints: null };
}

function openLesson(kind: "listening" | "reading") {
  renderLessonPlayer({
    lesson: buildLesson([sentenceStep(kind)], { language: "pt", targetLanguage: "it" }),
  });
}

async function placeWords(words: string[]) {
  const bank = page.getByRole("group", { name: "Word bank" });

  for (const word of words) {
    // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
    await bank.getByRole("button", { exact: true, name: word }).click();
  }
}

const feedback = page.getByRole("region", { name: "Answer feedback" });
const explain = page.getByRole("dialog", { name: "Explain" });
const check = page.getByRole("button", { name: /^Check/u });
const tryAgain = page.getByRole("button", { name: /^Try again/u });

async function expectOtherVersion(version: string) {
  await feedback.getByRole("button", { name: "Explain" }).click();

  await expect.element(explain.getByText("Also correct:")).toBeVisible();
  await expect.element(explain.getByText(version, { exact: true })).toBeVisible();
}

/** A first miss says only that it missed: the answer waits for the second try. */
async function expectFirstMiss() {
  await expect.element(feedback.getByText("Not quite")).toBeVisible();
  await expect.element(feedback.getByText("Right answer:")).not.toBeInTheDocument();
  await expect.element(tryAgain).toBeVisible();
}

describe("word orders", () => {
  it.each([
    {
      kind: "reading" as const,
      lessonVersion: SENTENCE,
      words: ["Quando", "pioveva", "è", "arrivato", "l'autobus"],
    },
  ])(
    "accepts a $kind built in another right order, marking every word right and showing the lesson's",
    async ({ kind, lessonVersion, words }) => {
      openLesson(kind);

      await placeWords(words);
      await check.click();

      await expect.element(feedback.getByText("Correct!")).toBeVisible();

      await expectCount(
        page
          .getByRole("group", { name: "Your answer" })
          .getByRole("button", { name: /\. Correct\.$/u }),
        words.length,
      );

      await expect.element(feedback.getByText(EXPLANATION)).toBeVisible();

      await expectOtherVersion(lessonVersion);
    },
  );
});

const CHECK_FAILED = "We couldn’t check your answer this time. Try again.";
const WRONG_ORDER = ["pioveva", "Quando", "l'autobus", "è", "arrivato"];

describe("a conversation's accepted reply", () => {
  it("shows the reply the learner sent in Explain and on the next turn", async () => {
    const conversation = getPreviewEntry("language-reply-conversation");
    assert(conversation);

    await atViewport({ height: 844, width: 390 }, async () => {
      renderLessonPlayer({ lesson: previewLesson(conversation, "answering") });
      const send = page.getByRole("button", { name: /^Send/u });
      const sent = page.getByRole("listitem").filter({ hasText: "You say:" }).last();

      await placeWords(["yes", "I", "saw", "it", "online"]);
      await send.click();
      await page.getByRole("button", { name: /^Continue/u }).click();

      await placeWords(["near", "the", "station"]);
      await send.click();
      await feedback.getByRole("button", { name: "Explain" }).click();

      await expect.element(page.getByText("Is it near the station?")).toBeVisible();
      await expect.element(sent).toMatchTextContent("You say: Near the station?");

      await page
        .getByRole("dialog")
        .getByRole("button", { name: /^Continue/u })
        .click();

      await expect.element(sent).toMatchTextContent("You say: Near the station?");
      await expect.element(page.getByText("Is it near the station?")).not.toBeInTheDocument();
    });
  });
});

const TICKET_REPLY = "Solo andata, grazie.";
const TICKET_WHY = "Solo andata is a one-way ticket.";

function ticketLesson() {
  const step = replyTurn({
    conversation: {
      language: "en",
      partner: "Ticket clerk",
      targetLanguage: "it",
      turns: [
        {
          cue: "Ask for a one-way ticket and say thanks.",
          distractors: ["ritorno"],
          explanation: TICKET_WHY,
          sentence: TICKET_REPLY,
          them: { text: "Vuole anche il ritorno?", translation: "Do you want a return too?" },
          translation: "One way, thank you.",
        },
      ],
    },
    id: crypto.randomUUID(),
    index: 0,
  });

  return buildLesson([step], { language: "en", targetLanguage: "it" });
}

function serverVerdict(result: { checked: boolean; isCorrect: boolean }) {
  return vi.fn<LessonPlayerAdapters["checkStep"]>(async () => ({
    result: {
      ...result,
      correctAnswer: TICKET_REPLY,
      corrections: [],
      expected: null,
      feedback: result.checked ? TICKET_WHY : null,
      keyPoints: null,
      savedMistake: false,
      score: null,
      spelling: null,
    },
    status: "checked",
  }));
}

describe("a conversation reply no listed answer matches", () => {
  const send = page.getByRole("button", { name: /^Send/u });
  const placed = page.getByRole("group", { name: "Your answer" });

  it("asks the server, and shows one it accepts as sent, with the lesson's reply and its reason in Explain", async () => {
    const lesson = ticketLesson();
    const checkStep = serverVerdict({ checked: true, isCorrect: true });
    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await placeWords(["grazie", "solo", "andata"]);
    await send.click();

    await expect.element(feedback.getByText("Correct!")).toBeVisible();

    expect(checkStep.mock.calls[0]?.[0].answer).toStrictEqual({
      arrangedWords: ["grazie.", "Solo", "andata,"],
      kind: "reply",
    });

    await expect.element(feedback.getByText(TICKET_WHY)).not.toBeInTheDocument();

    await expectCount(placed.getByRole("button", { name: /\. Correct\.$/u }), 3);

    await feedback.getByRole("button", { name: "Explain" }).click();

    await expect.element(explain.getByText("Also correct:")).toBeVisible();
    await expect.element(explain.getByText(TICKET_REPLY, { exact: true })).toBeVisible();
    await expect.element(explain.getByText(TICKET_WHY)).toBeVisible();

    await expect
      .element(explain.getByRole("listitem").filter({ hasText: "You say:" }).last())
      .toMatchTextContent("You say: grazie solo andata");
  });

  it("shows one nobody could check as the lesson's reply alone, with no marks and no daily limit", async () => {
    const lesson = ticketLesson();
    const checkStep = serverVerdict({ checked: false, isCorrect: false });
    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await placeWords(["grazie", "solo", "andata"]);
    await send.click();

    await expect.element(feedback.getByText("Not checked this time")).toBeVisible();
    await expect.element(feedback.getByText(TICKET_REPLY)).toBeVisible();
    await expect.element(feedback.getByText(/checked a few times today/u)).not.toBeInTheDocument();

    await expectCount(
      placed.getByRole("button", { name: /Correct\.$|Incorrect\.$|Remove\.$/u }),
      0,
    );

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
  });
});

describe("pending word orders", () => {
  it.each([
    {
      kind: "reading" as const,
      spoken: false,
      words: ["Quando", "pioveva", "è", "arrivato", "l'autobus"],
    },
    {
      kind: "listening" as const,
      spoken: true,
      words: ["o", "ônibus", "chegou.", "Quando", "chovia,"],
    },
  ])(
    "waits for the server to accept a missing $kind order (spoken fallback: $spoken)",
    async ({ kind, spoken, words }) => {
      const localStep = sentenceStep(kind, true);

      const step = spoken
        ? { ...spokenAnswerStep(), id: localStep.id, listening: localStep.exercise }
        : localStep;

      const lesson = buildLesson([step], { language: "pt", targetLanguage: "it" });
      const serverExercise = sentenceStep(kind);
      const serverStep = spoken ? { ...step, listening: serverExercise.exercise } : serverExercise;

      const server = localAdapters(
        buildLesson([{ ...serverStep, id: step.id }], { language: "pt", targetLanguage: "it" }),
      );

      const reply = Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["checkStep"]>>>();
      const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>(() => reply.promise);

      renderLessonPlayer({
        adapters: buildAdapters(lesson, { checkStep, gradeSpokenAnswer: vi.fn() }),
        lesson,
      });

      if (spoken) {
        await chooseScreenOption("I can’t talk now");
      }

      await placeWords(words);
      await check.click();

      await expect.element(check).toHaveAttribute("aria-busy", "true");
      await expect.element(feedback).not.toBeInTheDocument();

      const sent = checkStep.mock.calls[0]?.[0];

      expect(sent).toBeDefined();

      reply.resolve(await server.checkStep(sent!));

      await expect.element(feedback.getByText("Correct!")).toBeVisible();

      await expectOtherVersion(kind === "reading" ? SENTENCE : TRANSLATION);
    },
  );

  it.each(["reading"] as const)(
    "waits for a real %s miss before offering another try, and shows the answer after the second",
    async (kind) => {
      const step = sentenceStep(kind, true);
      const lesson = buildLesson([step], { language: "pt", targetLanguage: "it" });
      const server = localAdapters(lesson);
      const first = Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["checkStep"]>>>();

      const second =
        Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["checkStep"]>>>();

      const checkStep = vi
        .fn<LessonPlayerAdapters["checkStep"]>()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise);

      renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

      await placeWords(
        kind === "reading"
          ? ["pioveva", "Quando", "l'autobus", "è", "arrivato"]
          : ["ônibus", "o", "Quando", "chovia,", "chegou."],
      );

      await check.click();

      await expect.element(check).toHaveAttribute("aria-busy", "true");
      await expect.element(feedback).not.toBeInTheDocument();

      first.resolve(await server.checkStep(checkStep.mock.calls[0]![0]));
      await expectFirstMiss();

      await tryAgain.click();

      await expect.element(feedback).not.toBeInTheDocument();

      await check.click();

      await expect.element(check).toHaveAttribute("aria-busy", "true");

      second.resolve(await server.checkStep(checkStep.mock.calls[1]![0]));

      await expect.element(feedback.getByText("Not quite")).toBeVisible();

      await expect
        .element(
          feedback.getByText(
            kind === "reading" ? /^Right answer:.*arrivato$/u : /^Right answer:.*chegou\.$/u,
          ),
        )
        .toBeVisible();

      await expect.element(feedback.getByRole("insertion").first()).toBeVisible();
      await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
    },
  );

  it.each([true])("keeps a locally right answer instant (pending: %s)", async (ordersPending) => {
    const lesson = buildLesson([sentenceStep("reading", ordersPending)]);
    const reply = Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["checkStep"]>>>();

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: () => reply.promise }),
      lesson,
    });

    await placeWords(["Quando", "pioveva", "l'autobus", "è", "arrivato"]);
    await check.click();

    await expect.element(feedback.getByText("Correct!")).toBeVisible();
  });

  it("keeps a non-pending local miss instant", async () => {
    const lesson = buildLesson([sentenceStep("reading")]);
    const reply = Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["checkStep"]>>>();

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: () => reply.promise }),
      lesson,
    });

    await placeWords(["pioveva", "Quando", "l'autobus", "è", "arrivato"]);
    await check.click();
    await expectFirstMiss();
  });

  it("keeps the words in place while the server checks them, and frees them if the check fails", async () => {
    const lesson = buildLesson([sentenceStep("reading", true)], {
      language: "pt",
      targetLanguage: "it",
    });

    const reply = Promise.withResolvers<Awaited<ReturnType<LessonPlayerAdapters["checkStep"]>>>();
    const checkStep = vi.fn<LessonPlayerAdapters["checkStep"]>(() => reply.promise);
    renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

    await placeWords(WRONG_ORDER);
    await check.click();

    await expect.element(check).toHaveAttribute("aria-busy", "true");

    const answer = page.getByRole("group", { name: "Your answer" });
    const firstPlaced = answer.getByRole("button", { exact: true, name: "pioveva" });

    await expect.element(firstPlaced).toBeDisabled();

    await expect
      .element(
        page
          .getByRole("group", { name: "Word bank" })
          .getByRole("button", { exact: true, name: "piove" }),
      )
      .toBeDisabled();

    reply.resolve({ status: "failed" });

    await expect.element(page.getByText(CHECK_FAILED)).toBeVisible();

    await answer.getByRole("button", { name: "Position 1: pioveva. Remove." }).click();

    await expect.element(answer.getByRole("button", { name: /pioveva/u })).not.toBeInTheDocument();
  });

  describe("a slow or failed check", () => {
    it("uses a new attempt for rearranged words after a failed check and reuses it for unchanged words", async () => {
      const lesson = buildLesson([sentenceStep("reading", true)], {
        language: "pt",
        targetLanguage: "it",
      });

      const checkStep = vi
        .fn<LessonPlayerAdapters["checkStep"]>()
        .mockRejectedValue(new Error("offline"));

      renderLessonPlayer({ adapters: buildAdapters(lesson, { checkStep }), lesson });

      await placeWords(WRONG_ORDER);
      await check.click();

      await expect.element(page.getByText(CHECK_FAILED)).toBeVisible();
      expect(checkStep).toHaveBeenCalledOnce();

      const first = checkStep.mock.calls[0]![0];

      expect(first.attemptId).toStrictEqual(expect.any(String));

      await page
        .getByRole("group", { name: "Your answer" })
        .getByRole("button", { name: "Position 1: pioveva. Remove." })
        .click();

      await placeWords(["pioveva"]);
      await check.click();

      await expect.element(page.getByText(CHECK_FAILED)).toBeVisible();
      expect(checkStep).toHaveBeenCalledTimes(2);

      const rearranged = checkStep.mock.calls[1]![0];

      expect(rearranged.answer).not.toStrictEqual(first.answer);
      expect(rearranged.attemptId).toStrictEqual(expect.any(String));
      expect(rearranged.attemptId).not.toBe(first.attemptId);

      await check.click();

      await expect.element(page.getByText(CHECK_FAILED)).toBeVisible();
      expect(checkStep).toHaveBeenCalledTimes(3);

      const retried = checkStep.mock.calls[2]![0];

      expect(retried.answer).toStrictEqual(rearranged.answer);
      expect(retried.attemptId).toBe(rearranged.attemptId);
    });
  });
});

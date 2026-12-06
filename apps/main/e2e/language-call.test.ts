import { randomUUID } from "node:crypto";
import { type Page } from "@playwright/test";
import { PROFILE_QUESTIONS } from "@zoonk/core/profile/questions/profile-question-contract";
import { prisma } from "@zoonk/db";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { RENTING_SCENARIO } from "@zoonk/testing/fixtures/language";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { expect, test } from "./fixtures";
import { holdActionAnswer } from "./held-action";
import { createLanguageLearner } from "./language-learner";
import {
  CHARACTER_CHECK_IN,
  CHARACTER_GOODBYE,
  CHARACTER_REPLY,
  answerLiveCalls,
  blockMicrophone,
} from "./live-peer";
import { stopTest, testLeave, testQuestion } from "./onboarding-fixtures";
import { openAs, pressThrough } from "./study-day";
import { stubBuddy } from "./tutor-answer";

const LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const;
const GOAL_DAYS_AHEAD = 90;
const ANSWERED = ["reason", "targetDate", "level", "schedule", "buddy", "followUps"];
/** No run voices this bank's clips, so it's dated long ago: a missing clip is asked for on Play. */
const BANK_WRITTEN_AT = new Date("2026-01-01T00:00:00.000Z");

function createCall({
  chapterId,
  goalId,
  minutes = 2,
  userId,
}: {
  chapterId: string;
  goalId: string;
  minutes?: number;
  userId: string;
}) {
  return prisma.languageConversation.create({
    data: {
      chapterId,
      goalId,
      kind: "practice",
      language: "pt",
      level: "A2",
      liveModel: "openai/gpt-live-1.1",
      minutes,
      scenario: RENTING_SCENARIO,
      targetLanguage: "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId,
    },
  });
}

/** Two of its three goals met, with a line to say better. */
function createFinishedCall({
  chapterId,
  goalId,
  userId,
}: {
  chapterId: string;
  goalId: string;
  userId: string;
}) {
  const [available, viewing] = RENTING_SCENARIO.objectives;

  return prisma.languageConversation.create({
    data: {
      chapterId,
      endedAt: new Date(),
      feedback: {
        encouragement: "You kept the call going.",
        improve: {
          better: "Can I see it on Saturday?",
          said: "I want see Saturday.",
          why: "Pergunte com “Can I”.",
        },
        kind: "call",
        missedGoals: [],
        pronunciation: [],
        wentWell: ["Is it still available?"],
      },
      goalId,
      kind: "practice",
      language: "pt",
      level: "A2",
      liveModel: "openai/gpt-live-1.1",
      minutes: 2,
      objectivesMet: [available?.label, viewing?.label].filter((label) => label !== undefined),
      scenario: RENTING_SCENARIO,
      spokenSeconds: 70,
      startedAt: new Date(),
      status: "completed",
      targetLanguage: "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId,
    },
  });
}

function onboardingGoal({
  details,
  ...goal
}: {
  details: Record<string, string>;
  language: string;
  prompt: string;
  targetLanguage: string;
  title: string;
  userId: string;
}) {
  return goalFixture({
    details: { answered: [...ANSWERED, ...PROFILE_QUESTIONS], level: "A2", ...details },
    kind: "language",
    planRevealedAt: null,
    targetDate: new Date(Date.now() + GOAL_DAYS_AHEAD * MS_PER_DAY),
    ...goal,
  });
}

function levelTestBankContent() {
  const questions = LEVELS.flatMap((level) =>
    (["reading", "listening"] as const).flatMap((skill) =>
      [0, 1].map((index) => ({
        answerIndex: 0,
        id: `${skill}-${level}-${index}`,
        level,
        options: [`Right ${level}`, "Wrong one", "Wrong two", "Wrong three"],
        passage: `A short ${skill} text at ${level}.`,
        question: `Question at ${level}?`,
        skill,
      })),
    ),
  );

  return {
    confirmations: [],
    questions,
    speaking: LEVELS.map((level) => ({
      level,
      sentence: `Say it at ${level}.`,
      translation: "Diga.",
    })),
  };
}

async function ensureLevelTestBank() {
  const content = levelTestBankContent();

  await prisma.languageLevelTest.upsert({
    create: {
      content,
      generatedAt: BANK_WRITTEN_AT,
      language: "pt",
      model: "test",
      promptVersion: "test",
      runId: "test",
      targetLanguage: "en",
    },
    update: { content, generatedAt: BANK_WRITTEN_AT },
    where: { languagePair: { language: "pt", targetLanguage: "en" } },
  });
}

const CLIP_URL = "https://audio.e2e.zoonk.test/listening.wav";
const CLIP_SAMPLE_RATE = 8000;
const CLIP_SAMPLES = 2400;
const LONG_CLIP_SAMPLES = CLIP_SAMPLE_RATE * 8;

function clipAudio(samples = CLIP_SAMPLES): Buffer {
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + samples, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(CLIP_SAMPLE_RATE, 24);
  header.writeUInt32LE(CLIP_SAMPLE_RATE, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples, 40);

  return Buffer.concat([header, Buffer.alloc(samples, 128)]);
}

async function routeSpeechClips(
  page: Page,
  { file = CLIP_URL, samples = CLIP_SAMPLES, url = CLIP_URL } = {},
) {
  const requests: unknown[] = [];
  let fileLoaded = false;

  await page.route("**/v1/speech-clips", async (route) => {
    requests.push(route.request().postDataJSON());

    await route.fulfill({ json: { durationMs: 300, id: randomUUID(), language: "en", url } });
  });

  await page.route(file, async (route) => {
    fileLoaded = true;
    await route.fulfill({ body: clipAudio(samples), contentType: "audio/wav" });
  });

  return { fileLoaded: () => fileLoaded, requests };
}

test.describe("Language calls", () => {
  test("a quiet learner is checked on, then the call says goodbye, hangs up and saves, and other pages still open by their link", async ({
    browser,
  }) => {
    const { goal, renting, user } = await createLanguageLearner();
    const call = await createCall({ chapterId: renting.id, goalId: goal.id, userId: user.id });
    const page = await openAs(browser, user);

    await answerLiveCalls(page, "answers");
    await page.clock.install();
    await page.goto(`/conversation/${call.id}`);
    await page.getByRole("button", { name: "Call Linda" }).click();

    const transcript = page.getByRole("log", { name: "Conversation" });

    await expect(transcript.getByText("Hi! Are you calling about the apartment?")).toBeVisible();

    await page.clock.fastForward("00:30");

    await expect(transcript.getByText(CHARACTER_CHECK_IN)).toBeVisible();
    await expect(transcript.getByText(CHARACTER_GOODBYE)).toBeHidden();

    await page.clock.fastForward("00:25");

    await expect(transcript.getByText(CHARACTER_GOODBYE)).toBeVisible();
    await expect(page.getByText("Linda is saying goodbye")).toBeVisible();

    await page.clock.fastForward("00:04");

    await expect(page.getByRole("list", { name: "2 of 3 stars" })).toBeVisible();

    await expect(
      prisma.languageConversation.findUniqueOrThrow({ where: { id: call.id } }),
    ).resolves.toMatchObject({ status: "completed" });

    // The result is screens the learner presses through, with the way on only on the last one.
    const wayOn = page.getByRole("link", { name: /^Continue/u });

    await expect(wayOn).toBeHidden();

    await pressThrough(page, () => page.keyboard.press("Enter"), wayOn);

    await expect(page.getByRole("heading", { level: 1, name: "To improve" })).toBeVisible();

    // A save that throws away every cached page leaves a page prerendered per link blank.
    await page.goto("/settings/about-you/watch");

    await expect(page.getByRole("button", { exact: true, name: "Anime" })).toBeVisible();

    await page.context().close();
  });

  test("past its talk time, the call says goodbye after the learner's typed answer and hangs up only once the goodbye had time to play", async ({
    browser,
  }) => {
    const { goal, renting, user } = await createLanguageLearner();

    const call = await createCall({
      chapterId: renting.id,
      goalId: goal.id,
      minutes: 1,
      userId: user.id,
    });

    const page = await openAs(browser, user);
    await answerLiveCalls(page, "answers");
    await page.clock.install();
    await page.goto(`/conversation/${call.id}`);
    await page.getByRole("button", { name: "Call Linda" }).click();

    const transcript = page.getByRole("log", { name: "Conversation" });
    const reply = page.getByRole("textbox", { name: "Type your reply" });

    const wrapUp = page
      .locator('[data-slot="call-turn"]')
      .getByText("Almost time. Linda will say goodbye after your answer.");

    await expect(transcript.getByText("Hi! Are you calling about the apartment?")).toBeVisible();

    // Held from here, the call's clock moves only with the test, however slow the machine is.
    await page.clock.pauseAt(new Date(Date.now() + 1000));

    const answerAfter20Seconds = async (text: string) => {
      await page.clock.runFor("00:20");
      await reply.fill(text);
      await page.keyboard.press("Enter");
    };

    // A reply every 20 s keeps the call's check-in away until its minute is nearly up.
    await answerAfter20Seconds("Yes, is it free?");
    await answerAfter20Seconds("How much is it?");
    await page.clock.runFor("00:10");
    await reply.fill("Can I see it on Saturday?");

    // Still typing as the minute ends: the goodbye waits for the reply.
    await expect(async () => {
      await page.keyboard.type(" ");
      await page.clock.runFor(1000);

      await expect(wrapUp).toBeVisible({ timeout: 100 });
    }).toPass();

    await expect(transcript.getByText(CHARACTER_GOODBYE)).toBeHidden();

    await page.keyboard.press("Enter");
    await page.clock.runFor("00:01");

    await expect(transcript.getByText("Can I see it on Saturday?")).toBeVisible();
    await expect(transcript.getByText(CHARACTER_REPLY)).toHaveCount(3);
    await expect(transcript.getByText(CHARACTER_GOODBYE)).toBeHidden();

    // Linda answers the reply first, then says goodbye once she stopped.
    await page.clock.runFor("00:02");

    await expect(transcript.getByText(CHARACTER_GOODBYE)).toBeVisible();
    await expect(page.getByText("Linda is saying goodbye")).toBeVisible();

    await page.clock.runFor("00:02");

    await expect(page.getByRole("button", { exact: true, name: "End" })).toBeVisible();

    await page.clock.runFor(1500);

    await expect(page.getByRole("list", { name: "2 of 3 stars" })).toBeVisible();

    await page.context().close();
  });

  test("a blocked microphone offers to type instead, before anything is reserved", async ({
    browser,
  }) => {
    const { goal, renting, user } = await createLanguageLearner();
    const call = await createCall({ chapterId: renting.id, goalId: goal.id, userId: user.id });
    const page = await openAs(browser, user);

    await blockMicrophone(page);
    await answerLiveCalls(page, "answers");
    await page.goto(`/conversation/${call.id}`);
    await page.getByRole("button", { name: "Call Linda" }).click();

    await expect(page.getByText("Your microphone is off")).toBeVisible();

    await expect(
      page.getByRole("status").filter({ hasText: "Your microphone is off" }),
    ).toBeFocused();

    await expect(
      prisma.liveCallConnection.count({ where: { conversationId: call.id } }),
    ).resolves.toBe(0);

    await page.getByRole("button", { name: "Type instead" }).click();

    await expect(page.getByRole("textbox", { name: "Type your reply" })).toBeFocused();

    await expect(
      page
        .getByRole("log", { name: "Conversation" })
        .getByText("Hi! Are you calling about the apartment?"),
    ).toBeVisible();

    await expect(page.getByText("Type your reply below.")).toBeVisible();

    await page.context().close();
  });

  test("calling again with a blocked microphone asks first instead of reserving a typed call", async ({
    browser,
  }) => {
    const { goal, renting, user } = await createLanguageLearner();
    const call = await createCall({ chapterId: renting.id, goalId: goal.id, userId: user.id });
    const page = await openAs(browser, user);

    const connections = () =>
      prisma.liveCallConnection.count({ where: { conversationId: call.id } });

    await blockMicrophone(page);
    const gateway = await answerLiveCalls(page, "silent");
    await page.clock.install();
    await page.goto(`/conversation/${call.id}`);
    await page.getByRole("button", { name: "Call Linda" }).click();
    await page.getByRole("button", { name: "Type instead" }).click();
    await gateway.asked;
    await page.clock.fastForward("00:16");
    await page.getByRole("button", { name: "Try again" }).click();

    await expect(page.getByText("Your microphone is off")).toBeVisible();
    await expect.poll(connections).toBe(1);

    await page.context().close();
  });

  test("a call that doesn't connect says so, takes typed replies while it rings and calls again", async ({
    browser,
  }) => {
    const { goal, renting, user } = await createLanguageLearner();
    const call = await createCall({ chapterId: renting.id, goalId: goal.id, userId: user.id });
    const page = await openAs(browser, user);

    const gateway = await answerLiveCalls(page, "silent");
    await page.clock.install();
    await page.goto(`/conversation/${call.id}`);
    await page.getByRole("button", { name: "Call Linda" }).click();

    await expect(page.getByText("Calling Linda…")).toBeVisible();

    await page.getByRole("textbox", { name: "Type your reply" }).fill("Hello?");
    await page.keyboard.press("Enter");

    await expect(page.getByRole("log", { name: "Conversation" }).getByText("Hello?")).toBeVisible();

    await gateway.asked;
    await page.clock.fastForward("00:16");

    await expect(
      page.getByRole("alert").filter({ hasText: "The call didn't connect" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect(page.getByText("Calling Linda…")).toBeVisible();

    await page.getByRole("button", { exact: true, name: "End" }).click();

    await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();

    await expect(
      prisma.languageConversation.findUniqueOrThrow({ where: { id: call.id } }),
    ).resolves.toMatchObject({ endedAt: null, status: "ready" });

    await page.context().close();
  });

  test("a learner asks the buddy about a finished call from its result, and the answer is there when the result opens again", async ({
    browser,
  }) => {
    const { goal, renting, user } = await createLanguageLearner();
    const page = await openAs(browser, user);

    const call = await createFinishedCall({
      chapterId: renting.id,
      goalId: goal.id,
      userId: user.id,
    });

    const answer = "Your call never asked about the deposit.";

    await stubBuddy({ answers: [{ answer }], page });
    await page.goto(`/conversation/${call.id}`);

    const ask = page.getByRole("button", { name: "Ask Zu about this call" });
    await ask.click();

    const drawer = page.getByRole("dialog", { name: "Zu" });

    await expect(drawer.getByText("Ask questions about this call")).toBeVisible();
    await expect(drawer.getByRole("button", { name: "How else could I say it?" })).toBeVisible();

    await drawer.getByRole("button", { name: "Why didn't I get every goal across?" }).click();

    await expect(drawer.getByText(answer)).toBeVisible();

    await expect(
      prisma.lessonQuestionThread.findFirstOrThrow({
        select: { languageConversationId: true },
        where: { userId: user.id },
      }),
    ).resolves.toEqual({ languageConversationId: call.id });

    await page.reload();
    await ask.click();

    await expect(drawer.getByText("Why didn't I get every goal across?")).toBeVisible();
    await expect(drawer.getByText(answer)).toBeVisible();

    await page.context().close();
  });
});

test.describe("Language practice in the plan", () => {
  test("onboarding's level test says where the learner is and ends on reading alone when they can't listen", async ({
    noProgressUser,
    userWithoutProgress: page,
  }, testInfo) => {
    const [goal] = await Promise.all([
      onboardingGoal({
        details: { reason: "Trabalho" },
        language: "pt",
        prompt: "quero melhorar meu inglês",
        targetLanguage: "en",
        title: "Inglês para o trabalho",
        userId: noProgressUser.id,
      }),
      ensureLevelTestBank(),
    ]);

    await page.goto(`/start/${goal.id}`);

    await expect(page.getByRole("radio", { name: /Level test/u })).toBeChecked();

    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await expect(page.getByText("A short reading text at A2.")).toBeVisible();

    const leave = testLeave(page);

    for (const number of [1, 2, 3, 4]) {
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await expect(testQuestion(page, number, 12)).toBeVisible();
      // Stopping before a skill's questions are done would use no answer, so ✕ only leaves.
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await expect(leave).not.toHaveAttribute("aria-haspopup");

      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await page.getByRole("radio", { name: /^Right [ABC][12]$/u }).click();
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await page.getByRole("button", { name: "Confirm" }).click();
    }

    await expect(testQuestion(page, 5, 12)).toBeVisible();
    await expect(leave).toHaveAttribute("aria-haspopup", "dialog");
    await expect(page.getByRole("button", { name: "Can't listen now" })).toBeVisible();

    // A message that doesn't play leaves one way to try it again: the button that plays it.
    await page.route("**/v1/speech-clips", (route) => route.fulfill({ status: 503 }), { times: 1 });
    await page.getByRole("button", { name: "Play the message" }).click();

    await expect(page.getByText("The audio didn't play.")).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Try again" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Skip this question" })).toBeVisible();

    const clip = await routeSpeechClips(page);
    await page.getByRole("button", { name: "Try the audio again" }).click();

    await expect(page.getByRole("button", { name: "Play the message again" })).toBeVisible();

    expect(clip.requests).toStrictEqual([
      {
        language: "en",
        personal: false,
        text: expect.stringMatching(/^A short listening text at [ABC][12]\.$/u),
      },
    ]);

    expect(clip.fileLoaded()).toBe(true);

    await page.getByRole("button", { name: "I didn't understand" }).click();

    await expect(testQuestion(page, 6, 12)).toBeVisible();

    // "Can't listen now" silences a message that is still playing, before its answer is saved.
    await routeSpeechClips(page, { samples: LONG_CLIP_SAMPLES });
    await page.getByRole("button", { name: "Play the message" }).click();
    const stopAudio = page.getByRole("button", { name: "Stop the audio" });

    await expect(stopAudio).toBeVisible();

    await holdActionAnswer(page, `/start/${goal.id}`, {
      start: () => page.getByRole("button", { name: "Can't listen now" }).click(),
      whileHeld: () => expect(stopAudio).toBeHidden(),
    });

    await expect(page.getByRole("heading", { name: "Your English level" })).toBeVisible();

    await expect(
      page.getByText("You can take the test again later, from your plan."),
    ).toBeVisible();

    await expect(page.getByRole("button", { exact: true, name: "Continue" })).toBeEnabled();

    await page.reload();

    await expect(page.getByRole("heading", { name: "Your English level" })).toBeVisible();

    await expect(
      page.getByRole("listitem").filter({ hasText: /^Reading[ABC][12](?:–[ABC][12])?$/u }),
    ).toBeVisible();

    await expect(
      page.getByRole("listitem").filter({ hasText: /^ListeningNot tested yet$/u }),
    ).toBeVisible();

    // This goal's plan has no lesson yet, so the result names none.
    await expect(page.getByText("Up next", { exact: true })).toBeHidden();

    await page.screenshot({ path: testInfo.outputPath("level-result-no-next-lesson.png") });

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect
      .poll(async () => {
        const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });
        return saved.details;
      })
      .toMatchObject({
        answered: expect.arrayContaining(["placement"]),
        levelTest: {
          attempt: {
            answers: expect.arrayContaining([
              expect.objectContaining({ answerIndex: 0, id: "reading-A2-0" }),
              expect.objectContaining({ audioDeferred: true }),
            ]),
          },
        },
      });

    // A test that didn't finish both skills shows what it found and moves no level the plan uses.
    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(saved.details).not.toHaveProperty("skillLevels.listening");
    expect(saved.details).not.toHaveProperty("skillLevels.speaking");
  });

  test("a level test that skipped lessons says so under the levels, not under the title", async ({
    noProgressUser,
    userWithoutProgress: page,
  }, testInfo) => {
    const goal = await onboardingGoal({
      details: { reason: "Trabalho" },
      language: "pt",
      prompt: "quero melhorar meu inglês",
      targetLanguage: "en",
      title: "Inglês para o trabalho",
      userId: noProgressUser.id,
    });

    // The learner's own finished test, which onboarding shows when it opens.
    const attemptId = randomUUID();

    await prisma.goal.update({
      data: {
        details: {
          answered: [...ANSWERED, ...PROFILE_QUESTIONS],
          level: "A2",
          levelTest: {
            attemptId,
            result: {
              attemptId,
              finishedAt: new Date().toISOString(),
              lessonsSkipped: 3,
              levelsSkipped: ["A1"],
              ranges: { listening: { high: "B1", low: "A2" }, reading: { high: "B2", low: "B1" } },
            },
          },
          reason: "Trabalho",
        },
      },
      where: { id: goal.id },
    });

    await page.goto(`/start/${goal.id}`);

    await expect(page.getByRole("heading", { name: "Your English level" })).toBeVisible();
    await expect(page.getByText("3 lessons skipped", { exact: true })).toBeVisible();
    await expect(page.getByText(/you already know/u)).toBeHidden();

    await page.screenshot({ path: testInfo.outputPath("level-result-skipped.png") });
  });

  test("the level test's question waits while Stop saves, and its result shows the plan's next lesson", async ({
    noProgressUser,
    userWithoutProgress: page,
  }) => {
    const lessonTitle = `Ordering at a cafe ${uniqueTag(6)}`;

    const [goal, { lesson }] = await Promise.all([
      onboardingGoal({
        details: { reason: "Trabalho" },
        language: "pt",
        prompt: "quero melhorar meu inglês",
        targetLanguage: "en",
        title: "Inglês para o trabalho",
        userId: noProgressUser.id,
      }),
      playableLessonFixture({ lesson: { title: lessonTitle }, steps: ["check"] }),
      ensureLevelTestBank(),
    ]);

    await planFixture({ goalId: goal.id, items: [{ lessonId: lesson.id }] });

    await page.goto(`/start/${goal.id}`);
    await page.getByRole("button", { exact: true, name: "Start" }).click();

    for (const number of [1, 2, 3, 4]) {
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await expect(testQuestion(page, number, 12)).toBeVisible();

      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await page.getByRole("radio", { name: /^Right [ABC][12]$/u }).click();
      // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
      await page.getByRole("button", { name: "Confirm" }).click();
    }

    await expect(testQuestion(page, 5, 12)).toBeVisible();

    await holdActionAnswer(page, `/start/${goal.id}`, {
      start: () => stopTest(page),
      whileHeld: async () => {
        await expect(page.getByRole("button", { name: "Can't listen now" })).toBeDisabled();
        await expect(page.getByRole("radio", { name: /^Right [ABC][12]$/u })).toBeDisabled();
      },
    });

    await expect(page.getByRole("heading", { name: "Your English level" })).toBeVisible();

    // The course result's row: the title, then "Up next", and no length, which this result doesn't have.
    await expect(
      page
        .getByRole("main")
        .locator("div")
        .filter({ hasText: new RegExp(`^${lessonTitle}Up next$`, "u") })
        .first(),
    ).toBeVisible();
  });
});

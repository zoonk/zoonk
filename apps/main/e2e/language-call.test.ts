import { type Page } from "@playwright/test";
import { getSpeechClipKey } from "@zoonk/core/audio/speech-clip-key";
import { PROFILE_QUESTIONS } from "@zoonk/core/profile/questions/profile-question-rules";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { RENTING_SCENARIO, languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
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
import { openAs, pressThrough } from "./study-flow";
import { stubBuddy } from "./tutor-answer";

const LEVELS = ["A1", "A2", "B1", "B2", "C1"] as const;
const ANSWERED = ["reason", "level", "buddy", "followUps"];
const CLIP_URL = "https://audio.e2e.zoonk.test/listening.wav";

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
  return db
    .insert(tables.languageConversations)
    .values({
      chapterId,
      goalId,
      kind: "practice",
      language: "pt",
      level: "A2",
      liveModel: "google/gemini-live-1",
      minutes,
      scenario: RENTING_SCENARIO,
      targetLanguage: "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId,
    })
    .returning()
    .then(foundRow);
}

function createFinishedCall({
  chapterId,
  goalId,
  userId,
}: {
  chapterId: string;
  goalId: string;
  userId: string;
}) {
  return db
    .insert(tables.languageConversations)
    .values({
      chapterId,
      endedAt: new Date(),
      feedback: {
        communication: "You kept the call going.",
        corrections: [
          {
            occurrences: [{ better: "Can I see it on Saturday?", said: "I want see Saturday." }],
            why: "Pergunte com “Can I”.",
          },
        ],
        kind: "call",
        pronunciation: [],
        strength: "Is it still available?",
      },
      goalId,
      kind: "practice",
      language: "pt",
      level: "A2",
      liveModel: "google/gemini-live-1",
      minutes: 2,
      scenario: RENTING_SCENARIO,
      spoke: true,
      spokenSeconds: 70,
      startedAt: new Date(),
      status: "completed",
      targetLanguage: "en",
      titleSnapshot: RENTING_SCENARIO.title,
      userId,
    })
    .returning()
    .then(foundRow);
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

  await db
    .insert(tables.languageLevelTests)
    .values({
      content,
      language: "pt",
      model: "test",
      promptVersion: "test",
      runId: "test",
      targetLanguage: "en",
    })
    .onConflictDoUpdate({
      set: { content },
      target: [tables.languageLevelTests.language, tables.languageLevelTests.targetLanguage],
    });

  await db
    .insert(tables.mediaAssets)
    .values(
      content.questions
        .filter(({ skill }) => skill === "listening")
        .map(({ passage }) => ({
          kind: "audio" as const,
          language: "en",
          model: "test",
          promptVersion: "test",
          reuseKey: getSpeechClipKey({ language: "en", text: passage }),
          runId: "test",
          url: CLIP_URL,
        })),
    )
    .onConflictDoNothing();
}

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

const TURN_ENDS_MS = 2500;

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

    // A turn can end only once the character has been quiet for two seconds.
    await page.clock.runFor(TURN_ENDS_MS);
    await page.clock.fastForward("00:30");

    await expect(transcript.getByText(CHARACTER_CHECK_IN)).toBeVisible();
    await expect(transcript.getByText(CHARACTER_GOODBYE)).toBeHidden();

    await page.clock.fastForward("00:25");

    await expect(transcript.getByText(CHARACTER_GOODBYE)).toBeVisible();
    await expect(page.getByText("Linda is saying goodbye")).toBeVisible();

    await page.clock.fastForward("00:04");

    await expect(page.getByRole("heading", { name: "Call ended" })).toBeVisible();

    await expect(
      db.query.languageConversations.findFirst({ where: { id: call.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    // The result is screens the learner presses through, with the way on only on the last one.
    const wayOn = page.getByRole("link", { name: /^Continue/u });

    const enter = () => page.keyboard.press("Enter");

    await expect(wayOn).toBeHidden();

    // What the call earned follows its feedback: a first finished call's Heart glasses.
    await pressThrough(page, enter, wayOn);

    await expect(page.getByRole("heading", { level: 1, name: "Heart glasses!" })).toBeVisible();

    // A save that throws away every cached page leaves a page prerendered per link blank.
    await page.goto("/settings/about-you/watch");

    await expect(page.getByRole("button", { exact: true, name: "Anime" })).toBeVisible();

    await page.context().close();
  });

  test("a learner who keeps answering gets a goodbye as the last answer, before the time runs out", async ({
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

    const answer = async () => {
      await page.clock.fastForward("00:21");
      await page.getByRole("textbox", { name: "Type your reply" }).fill("I'm not sure yet.");
      await page.keyboard.press("Enter");
      await page.clock.runFor(TURN_ENDS_MS);
    };

    await answer();
    await answer();
    await answer();

    await expect(transcript.getByText(CHARACTER_REPLY)).toHaveCount(3);

    // Over 90 s of the 120 are gone: too few for one more round like these, of 23 s, and a goodbye.
    await answer();

    await expect(transcript.getByText(CHARACTER_GOODBYE)).toBeVisible();

    await page.clock.fastForward("00:04");

    await expect(page.getByRole("heading", { name: "Call ended" })).toBeVisible();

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
      db.$count(tables.liveCallConnections, eq(tables.liveCallConnections.conversationId, call.id)),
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

  test("a call that doesn't connect says so, takes typed replies while it rings and calls again", async ({
    browser,
  }) => {
    const { goal, renting, user } = await createLanguageLearner();
    const call = await createCall({ chapterId: renting.id, goalId: goal.id, userId: user.id });
    const page = await openAs(browser, user);

    await answerLiveCalls(page, "silent");
    const answered = page.waitForResponse("**/live-session/**");
    await page.clock.install();
    await page.goto(`/conversation/${call.id}`);
    await page.getByRole("button", { name: "Call Linda" }).click();

    await expect(page.getByText("Calling Linda…")).toBeVisible();

    await page.getByRole("textbox", { name: "Type your reply" }).fill("Hello?");
    await page.keyboard.press("Enter");

    await expect(page.getByRole("log", { name: "Conversation" }).getByText("Hello?")).toBeVisible();

    await answered;
    await page.clock.fastForward("00:26");

    await expect(
      page.getByRole("alert").filter({ hasText: "The call didn’t connect" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect(page.getByText("Calling Linda…")).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Cancel" }).click();

    await expect(page.getByRole("button", { name: "Call Linda" })).toBeVisible();

    await expect(
      db.query.languageConversations.findFirst({ where: { id: call.id } }).then(foundRow),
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

    const answer = "Could I come by on Saturday?";

    await stubBuddy({ answers: [{ answer }], page });
    await page.goto(`/conversation/${call.id}`);

    const ask = page.getByRole("button", { exact: true, name: "Ask Zu" });

    await expect(ask).toHaveAccessibleDescription("About this call");

    await ask.click();

    const drawer = page.getByRole("dialog", { name: "Zu" });

    await expect(drawer.getByText("Ask questions about this call")).toBeVisible();
    await expect(drawer.getByRole("button", { name: "How else could I say it?" })).toBeVisible();

    await drawer.getByRole("button", { name: "How else could I say it?" }).click();

    await expect(drawer.getByText(answer)).toBeVisible();

    await expect(
      db.query.lessonQuestionThreads
        .findFirst({ columns: { languageConversationId: true }, where: { userId: user.id } })
        .then(foundRow),
    ).resolves.toEqual({ languageConversationId: call.id });

    await page.reload();
    await ask.click();

    await expect(drawer.getByText("How else could I say it?")).toBeVisible();
    await expect(drawer.getByText(answer)).toBeVisible();

    await page.context().close();
  });
});

async function answerReading(page: Page, questions: number[]) {
  for (const number of questions) {
    // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
    await expect(testQuestion(page, number, 12)).toBeVisible();
    // oxlint-disable-next-line no-await-in-loop -- Stopping before a skill is done would use no answer.
    await expect(testLeave(page)).not.toHaveAttribute("aria-haspopup");

    // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
    await page.getByRole("radio", { name: /^Right [ABC][12]$/u }).click();
    // oxlint-disable-next-line no-await-in-loop -- Questions come one at a time.
    await page.getByRole("button", { name: "Confirm" }).click();
  }
}

test.describe("Language practice in the plan", () => {
  test("the level test's questions give way to a saved result until the learner starts a retake", async ({
    noProgressUser,
    userWithoutProgress: page,
  }, testInfo) => {
    const [{ goal }] = await Promise.all([
      languageGoalFixture({ userId: noProgressUser.id }),
      ensureLevelTestBank(),
    ]);

    await db
      .update(tables.goals)
      .set({
        details: { answered: [...ANSWERED, "placement"], level: "A2" },
        planRevealedAt: new Date(),
      })
      .where(eq(tables.goals.id, goal.id));

    await page.goto("/level-test");
    await page.getByRole("button", { exact: true, name: "Start" }).click();

    await answerReading(page, [1, 2, 3, 4]);

    await expect(testQuestion(page, 5, 12)).toBeVisible();

    await stopTest(page);

    await expect(page.getByText("Not tested yet")).toBeVisible();

    await page.reload();

    const retake = page.getByRole("button", { name: "Take the test again" });

    await expect(retake).toBeVisible();

    await page.screenshot({ path: testInfo.outputPath("plan-saved-language-result.png") });
    await retake.click();

    await expect(page.getByRole("button", { exact: true, name: "Start" })).toBeVisible();

    await page.reload();

    await expect(retake).toBeVisible();
  });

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

    await expect(page.getByRole("heading", { name: "Already know some English?" })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Start test" }).click();

    await expect(page.getByText("A short reading text at A2.")).toBeVisible();

    const leave = testLeave(page);

    await answerReading(page, [1]);

    await expect(testQuestion(page, 2, 12)).toBeVisible();

    await leave.click();

    await expect(page.getByRole("heading", { name: "Continue your test" })).toBeVisible();

    await page.screenshot({ path: testInfo.outputPath("today-test-in-progress.png") });
    await page.getByRole("link", { exact: true, name: "Continue" }).click();

    await answerReading(page, [2, 3, 4]);

    await expect(testQuestion(page, 5, 12)).toBeVisible();
    await expect(leave).toHaveAttribute("aria-haspopup", "dialog");
    await expect(page.getByRole("button", { name: "Skip listening" })).toBeVisible();

    // A message that doesn't play leaves one way to try it again: the button that plays it.
    const requests: string[] = [];

    await page.route("**/v1/speech-clips", (route) => {
      requests.push(route.request().url());
      return route.fulfill({ status: 503 });
    });

    await page.route(CLIP_URL, (route) => route.fulfill({ status: 503 }), { times: 1 });
    await page.getByRole("button", { name: "Play the message" }).click();

    await expect(page.getByText("The audio didn’t play.")).toBeVisible();
    await expect(page.getByRole("button", { exact: true, name: "Try again" })).toHaveCount(0);
    await expect(page.getByRole("button", { exact: true, name: "Skip" })).toBeVisible();

    await page.route(CLIP_URL, (route) =>
      route.fulfill({ body: clipAudio(), contentType: "audio/wav" }),
    );

    await page.getByRole("button", { name: "Try the audio again" }).click();

    await expect(page.getByRole("button", { name: "Play the message again" })).toBeVisible();

    await expect(page.getByRole("button", { name: "I didn’t understand" })).toBeVisible();
    expect(requests).toStrictEqual([]);

    await page.getByRole("button", { name: "I didn’t understand" }).click();

    await expect(testQuestion(page, 6, 12)).toBeVisible();

    // "Skip listening" silences a message that is still playing, before its answer is saved.
    await page.route(CLIP_URL, (route) =>
      route.fulfill({ body: clipAudio(LONG_CLIP_SAMPLES), contentType: "audio/wav" }),
    );

    await page.getByRole("button", { name: "Play the message" }).click();
    const stopAudio = page.getByRole("button", { name: "Stop the audio" });

    await expect(stopAudio).toBeVisible();

    await holdActionAnswer(page, `/start/${goal.id}`, {
      start: () => page.getByRole("button", { name: "Skip listening" }).click(),
      whileHeld: () => expect(stopAudio).toBeHidden(),
    });

    await expect(page.getByRole("heading", { name: /^Start at [ABC][12]/u })).toBeVisible();

    await expect(
      page
        .getByRole("listitem")
        .filter({ hasText: "Your reading answers set the starting level." }),
    ).toBeVisible();

    await expect(page.getByRole("button", { exact: true, name: "Continue" })).toBeEnabled();

    await page.reload();

    await expect(page.getByRole("heading", { name: /^Start at [ABC][12]/u })).toBeVisible();

    await expect(
      page.getByRole("listitem").filter({ hasText: /^Reading.*[ABC][12]/u }),
    ).toBeVisible();

    await expect(
      page.getByRole("listitem").filter({ hasText: /^Listening.*Not tested yet/u }),
    ).toBeVisible();

    // This goal's plan has no lesson yet, so the result highlights none.
    await expect(page.getByRole("main").locator("[data-highlighted]")).toBeHidden();

    await page.screenshot({ path: testInfo.outputPath("level-result-no-next-lesson.png") });

    await leave.click();

    await expect(page.getByRole("heading", { name: "Your test result is ready" })).toBeVisible();

    await page.screenshot({ path: testInfo.outputPath("today-result-ready.png") });
    await page.goto("/plan");

    await expect(page.getByRole("heading", { name: "Your test result is ready" })).toBeVisible();

    await page.getByRole("link", { name: "See your result" }).click();

    await expect(page.getByRole("heading", { name: /^Start at [ABC][12]/u })).toBeVisible();

    await page.getByRole("button", { exact: true, name: "Continue" }).click();

    await expect
      .poll(async () => {
        const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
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
    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    expect(saved.details).not.toHaveProperty("skillLevels.listening");
    expect(saved.details).not.toHaveProperty("skillLevels.speaking");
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
    await page.getByRole("button", { exact: true, name: "Start test" }).click();

    await answerReading(page, [1, 2, 3, 4]);

    await expect(testQuestion(page, 5, 12)).toBeVisible();

    await holdActionAnswer(page, `/start/${goal.id}`, {
      start: () => stopTest(page),
      whileHeld: async () => {
        await expect(page.getByRole("button", { name: "Skip listening" })).toBeDisabled();

        await expect(page.getByRole("radio", { name: /^Right [ABC][12]$/u })).toBeDisabled();
      },
    });

    await expect(page.getByRole("heading", { name: /^Start at [ABC][12]/u })).toBeVisible();

    // The course result's row: the title alone, with no length, which this result doesn't have.
    await expect(
      page
        .getByRole("main")
        .locator("[data-highlighted]")
        .filter({ hasText: new RegExp(`^${lessonTitle}$`, "u") }),
    ).toBeVisible();
  });
});

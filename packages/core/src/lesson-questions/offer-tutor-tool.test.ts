import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { mistakeFixture, playableMistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { pronunciationReviewFixture } from "@zoonk/testing/fixtures/pronunciation-reviews";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { normalizeString } from "@zoonk/utils/string";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepRequestReads } from "../_test-utils/keep-request-reads";
import { mockSession } from "../_test-utils/mock-session";
import { startAnytimeMock } from "../exams/mocks/start-anytime-mock";
import * as subscription from "../learner/facts/subscription";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { buddyTarget } from "./_test-utils/buddy-target";
import { claimLessonQuestionAnswer, completeLessonQuestionAnswer } from "./answer-lifecycle";
import { createLessonQuestion } from "./create-lesson-question";
import { getLessonQuestion } from "./get-lesson-question";
import { getLessonQuestionThread } from "./get-lesson-question-thread";
import { offerTutorTool } from "./offer-tutor-tool";

const NOW = new Date("2020-09-28T12:00:00Z");

const ANSWER_RUN = {
  answer: "Take the test below: passing it skips what you already know.",
  finishReason: "stop",
  generatedAt: NOW.toISOString(),
  model: "google/gemini-3.8-flash",
  promptVersion: "goal-tutor-test",
  provider: "google",
  runId: "run-goal-tutor",
};

async function setup({ skippedAreas = [] }: { skippedAreas?: string[] } = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics", "Deeper", "Practice"],
    skills: [
      { area: "English", lessons: 4, round: 0 },
      { area: "English", lessons: 4, round: 1 },
      { area: "Law", lessons: 1, round: 2 },
    ],
  });

  const { goal } = await unplannedGoalFixture({
    settings: { skippedAreas, startDate: "2020-09-28" },
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  return { goal, library, user };
}

async function learnSetup() {
  const user = await userFixture();
  const goal = await goalFixture({ timezone: "UTC", userId: user.id });

  await planFixture({ goalId: goal.id, graph: { skills: [] } });

  mockSession(user.id);

  return { goal };
}

const MOCK_AREAS = ["Mathematics", "Languages", "Philosophy"] as const;
const ASKED_FOR_MOCK = "I want to practice with a mock exam";

const MOCK_QUESTIONS: Record<(typeof MOCK_AREAS)[number], number> = {
  Languages: 8,
  Mathematics: 8,
  Philosophy: 2,
};

const MOCK_STRUCTURE = {
  formats: [],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "raw" },
    sections: MOCK_AREAS.map((name) => ({
      day: null,
      kind: "objective",
      minutes: 12,
      name,
      questions: MOCK_QUESTIONS[name],
    })),
    timeLimitMinutes: 36,
    totalQuestions: 18,
  },
  rules: [],
  subjects: MOCK_AREAS.map((name) => ({
    citation: { passage: "From the notice.", sourceId: "source" },
    name,
    questions: MOCK_QUESTIONS[name],
    topics: [],
    weight: null,
  })),
};

async function examSetup({
  areas = MOCK_AREAS,
  notice = true,
  plus,
}: {
  areas?: readonly string[];
  notice?: boolean;
  plus: boolean;
}) {
  const [user, blueprint, skills] = await Promise.all([
    userFixture(),
    notice ? examBlueprintFixture({ structure: MOCK_STRUCTURE }) : null,
    Promise.all(areas.map((area) => skillFixture({ name: `${area} ${randomUUID()}` }))),
  ]);

  const goal = await goalFixture({
    examBlueprintId: blueprint?.id ?? null,
    kind: "exam",
    timezone: "UTC",
    userId: user.id,
  });

  await Promise.all([
    planFixture({
      goalId: goal.id,
      graph: {
        skills: skills.map((skill, index) => ({
          area: areas[index] ?? "",
          lessons: 1,
          name: skill.name,
          round: 0,
          skillId: skill.id,
          weight: null,
        })),
      },
    }),
    plus
      ? db
          .insert(tables.subscriptions)
          .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" })
          .returning()
          .then(foundRow)
      : null,
  ]);

  mockSession(user.id);

  return { goal };
}

async function askBuddy(goalId: string, question = "The English lessons are too basic") {
  const created = await createLessonQuestion({
    input: { context: { kind: "plan" }, question, requestId: randomUUID() },
    target: buddyTarget(goalId),
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  const claimed = await claimLessonQuestionAnswer({ questionId: created.question.id });

  if (claimed.status !== "ready") {
    throw new Error(`Expected a claimed answer, received ${claimed.status}`);
  }

  return { questionId: created.question.id, revision: claimed.claim.revision };
}

describe("app tools the buddy offers", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("does not newly offer a chapter test failed today", async () => {
    const { goal, library, user } = await setup();

    await learningEventFixture({
      contentIds: { chapterId: library.chapters[0]?.id, testOutPassed: "false" },
      correctAnswers: 1,
      goalId: goal.id,
      incorrectAnswers: 7,
      kind: "questions",
      lessonKind: "testOut",
      userId: user.id,
    });

    const asked = await askBuddy(goal.id);

    await expect(
      offerTutorTool({ ...asked, area: "english", tool: "chapterTest" }),
    ).resolves.toStrictEqual({ reason: "testFailedToday", status: "unavailable" });
  });

  it("offers the test of the area's next chapter and keeps it with the answer", async () => {
    const { goal, library } = await setup();
    const asked = await askBuddy(goal.id);

    const result = await offerTutorTool({ ...asked, area: "english", tool: "chapterTest" });

    await expect(
      offerTutorTool({ ...asked, area: "english", tool: "chapterTest" }),
    ).resolves.toStrictEqual(result);

    expect(result).toMatchObject({
      offer: {
        chapterId: library.chapters[0]?.id,
        chapterTitle: library.chapters[0]?.title,
        goalId: goal.id,
        kind: "chapterTest",
      },
      status: "offered",
    });

    const lessonsLeft = result.status === "offered" && "lessonsLeft" in result.offer;

    expect(lessonsLeft).toBe(true);

    await completeLessonQuestionAnswer({ ...ANSWER_RUN, ...asked });

    const thread = await getLessonQuestionThread({
      contextKind: "plan",
      target: buddyTarget(goal.id),
    });

    expect(thread.status === "ready" ? thread.thread?.questions : null).toMatchObject([
      {
        answer: ANSWER_RUN.answer,
        toolOffer: { chapterId: library.chapters[0]?.id, kind: "chapterTest" },
      },
    ]);
  });

  it("says when a tool can't help now instead of offering it", async () => {
    const { goal } = await setup();
    const asked = await askBuddy(goal.id);

    await expect(
      offerTutorTool({ ...asked, area: "Law", tool: "chapterTest" }),
    ).resolves.toStrictEqual({ reason: "nothingToSkip", status: "unavailable" });

    await expect(offerTutorTool({ ...asked, tool: "conversationCall" })).resolves.toStrictEqual({
      reason: "notLanguage",
      status: "unavailable",
    });

    await expect(
      db.query.lessonQuestions.findFirst({ where: { id: asked.questionId } }).then(foundRow),
    ).resolves.toMatchObject({ toolOffer: null });
  });

  it("only lets the generation answering the learner's own question offer a tool", async () => {
    const { goal } = await learnSetup();
    const other = await userFixture();
    const asked = await askBuddy(goal.id);

    await expect(
      offerTutorTool({ ...asked, revision: asked.revision - 1, tool: "chapterTest" }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(other.id);

    await expect(offerTutorTool({ ...asked, tool: "chapterTest" })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(null);

    await expect(offerTutorTool({ ...asked, tool: "chapterTest" })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("offers choosing a mock to a learner whose plan includes mock exams, and keeps it", async () => {
    const { goal } = await examSetup({ plus: true });
    const asked = await askBuddy(goal.id, ASKED_FOR_MOCK);

    await expect(offerTutorTool({ ...asked, tool: "mockExam" })).resolves.toStrictEqual({
      offer: {
        access: "open",
        goalId: goal.id,
        kind: "mockExam",
        subjects: ["Mathematics", "Languages", "Philosophy"],
      },
      status: "offered",
    });

    await expect(
      db.query.lessonQuestions.findFirst({ where: { id: asked.questionId } }).then(foundRow),
    ).resolves.toMatchObject({ toolOffer: { goalId: goal.id, kind: "mockExam" } });
  });

  it("offers a free learner's mock locked with what Plus unlocks, never hidden", async () => {
    const free = await examSetup({ plus: false });
    const freeAsked = await askBuddy(free.goal.id, ASKED_FOR_MOCK);

    await expect(offerTutorTool({ ...freeAsked, tool: "mockExam" })).resolves.toStrictEqual({
      offer: {
        access: "plusRequired",
        goalId: free.goal.id,
        kind: "mockExam",
        subjects: ["Mathematics", "Languages", "Philosophy"],
      },
      status: "offered",
    });

    await expect(
      db.query.lessonQuestions.findFirst({ where: { id: freeAsked.questionId } }).then(foundRow),
    ).resolves.toMatchObject({ toolOffer: { access: "plusRequired", kind: "mockExam" } });
  });

  it("opens a saved free mock with Plus and checks membership again at start", async () => {
    const { goal } = await examSetup({ notice: false, plus: false });
    const asked = await askBuddy(goal.id, ASKED_FOR_MOCK);
    await offerTutorTool({ ...asked, tool: "mockExam" });
    await completeLessonQuestionAnswer({ ...ANSWER_RUN, ...asked });

    const membership = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: goal.userId, status: "active" })
        .returning(),
    );

    const kept = keepRequestReads(subscription.readActiveSubscription);
    const read = vi.spyOn(subscription, "readActiveSubscription").mockImplementation(kept);
    const thread = await getLessonQuestionThread({ target: buddyTarget(goal.id) });

    expect(thread.status === "ready" && thread.thread?.questions[0]?.toolOffer).toMatchObject({
      access: "open",
      kind: "mockExam",
    });

    const start = () =>
      startAnytimeMock({
        goalId: goal.id,
        input: { shape: { area: null, day: null, kind: "full" } },
      });

    await expect(start()).resolves.toMatchObject({ status: "preparing" });

    await db.delete(tables.subscriptions).where(eq(tables.subscriptions.id, membership.id));

    await expect(start()).resolves.toMatchObject({ status: "plusRequired" });

    read.mockRestore();

    await expect(getLessonQuestion(asked)).resolves.toMatchObject({
      question: { toolOffer: { access: "plusRequired" } },
    });
  });

  it("offers a mock that can be prepared from the plan's topics without an exam notice", async () => {
    const { goal } = await examSetup({ notice: false, plus: true });
    const asked = await askBuddy(goal.id, ASKED_FOR_MOCK);

    await expect(offerTutorTool({ ...asked, tool: "mockExam" })).resolves.toMatchObject({
      offer: { access: "open", goalId: goal.id, kind: "mockExam" },
      status: "offered",
    });

    await expect(
      startAnytimeMock({
        goalId: goal.id,
        input: { shape: { area: null, day: null, kind: "full" } },
      }),
    ).resolves.toStrictEqual({ status: "preparing" });
  });

  it("never offers a mock for an exam without topics or a notice, or for a non-exam goal", async () => {
    const unbuilt = await examSetup({ areas: [], notice: false, plus: true });
    const unbuiltAsked = await askBuddy(unbuilt.goal.id, ASKED_FOR_MOCK);

    await expect(offerTutorTool({ ...unbuiltAsked, tool: "mockExam" })).resolves.toStrictEqual({
      reason: "noMock",
      status: "unavailable",
    });

    const { goal } = await learnSetup();
    const learnAsked = await askBuddy(goal.id, ASKED_FOR_MOCK);

    await expect(offerTutorTool({ ...learnAsked, tool: "mockExam" })).resolves.toStrictEqual({
      reason: "notExam",
      status: "unavailable",
    });

    const saved = await db.query.lessonQuestions.findMany({
      columns: { toolOffer: true },
      where: { id: { in: [unbuiltAsked, learnAsked].map((ask) => ask.questionId) } },
    });

    expect(saved).toStrictEqual([{ toolOffer: null }, { toolOffer: null }]);
  });
});

async function catalogCourseFixture(language: string) {
  const title = `Violão ${randomUUID().slice(0, 8)}`;
  const brand = await organizationFixture({ kind: "brand" });

  const course = await courseFixture({
    description: "Chords, rhythm and your first songs.",
    isPublished: true,
    language,
    normalizedTitle: normalizeString(title),
    organizationId: brand.id,
    title,
    visibility: "public",
  });

  return { brand, course, title };
}

describe("every feature the buddy can suggest", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts a new goal with the learner's words and the catalog's course while the free plan has room", async () => {
    const { goal } = await learnSetup();
    const { brand, course, title } = await catalogCourseFixture(goal.language);
    const asked = await askBuddy(goal.id, "I also want to learn the guitar");

    await expect(
      offerTutorTool({
        ...asked,
        goalWords: "  Learn the guitar to play at church  ",
        tool: "startGoal",
        topic: title,
      }),
    ).resolves.toStrictEqual({
      offer: {
        access: "open",
        course: {
          brandSlug: brand.slug,
          description: course.description,
          id: course.id,
          imageUrl: null,
          slug: course.slug,
          title,
        },
        goal: "Learn the guitar to play at church",
        kind: "startGoal",
        topic: title,
      },
      status: "offered",
    });

    await expect(
      db.query.lessonQuestions.findFirst({ where: { id: asked.questionId } }).then(foundRow),
    ).resolves.toMatchObject({ toolOffer: { access: "open", kind: "startGoal" } });
  });

  it("locks a new goal while the free plan can't start another today, though the learner follows one goal", async () => {
    const { goal } = await learnSetup();
    const userId = goal.userId;
    await usageRecordsFixture({ count: 3, createdAt: NOW, kind: "goal", userId });
    const asked = await askBuddy(goal.id, "I also want to learn the guitar");

    await expect(
      offerTutorTool({ ...asked, goalWords: "Learn the guitar", tool: "startGoal", topic: null }),
    ).resolves.toMatchObject({ offer: { access: "plusRequired", kind: "startGoal" } });
  });

  it("updates existing goal, Plus and practice call cards without rewriting the answers", async () => {
    const { goal } = await learnSetup();
    await usageRecordsFixture({ count: 3, createdAt: NOW, kind: "goal", userId: goal.userId });

    const saved = [
      { access: "plusRequired", course: null, goal: "Play guitar", kind: "startGoal" },
      { kind: "plus", subscribed: false },
      {
        call: {
          character: null,
          defaultMinutes: 2,
          limit: { period: "day", tier: "free" },
          minutes: [],
          paused: false,
          plusMinutes: [],
        },
        chapterId: randomUUID(),
        goalId: goal.id,
        kind: "conversationCall",
        unitTitle: "At the cafe",
      },
    ];

    await db
      .insert(tables.lessonQuestionThreads)
      .values({ goalId: goal.id, id: goal.id, kind: "plan", userId: goal.userId });

    await db
      .insert(tables.lessonQuestions)
      .values(
        saved.map((toolOffer) => ({
          answer: "Here you go.",
          contextKind: "plan" as const,
          contextSnapshot: {},
          goalId: goal.id,
          question: toolOffer.kind,
          requestFingerprint: randomUUID(),
          requestId: randomUUID(),
          status: "completed" as const,
          threadId: goal.id,
          toolOffer,
        })),
      );

    const membership = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: goal.userId, status: "active" })
        .returning(),
    );

    const read = async () => {
      const result = await getLessonQuestionThread({ target: buddyTarget(goal.id) });
      return result.status === "ready" && result.thread?.questions.map((turn) => turn.toolOffer);
    };

    await expect(read()).resolves.toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ access: "open", goal: "Play guitar" }),
        { kind: "plus", subscribed: true },
        expect.objectContaining({
          call: expect.objectContaining({ limit: null, minutes: [1, 2, 3, 5], plusMinutes: [] }),
        }),
      ]),
    );

    await db.delete(tables.subscriptions).where(eq(tables.subscriptions.id, membership.id));

    await expect(read()).resolves.toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ access: "plusRequired", goal: "Play guitar" }),
        { kind: "plus", subscribed: false },
        expect.objectContaining({
          call: expect.objectContaining({ minutes: [1, 2], plusMinutes: [3, 5] }),
        }),
      ]),
    );
  });

  it("starts a new goal openly with Plus, without a course when none matches", async () => {
    const { goal } = await examSetup({ plus: true });
    const asked = await askBuddy(goal.id, "I want to study for another exam");
    const topic = `Nothing like this ${randomUUID()}`;

    await expect(
      offerTutorTool({ ...asked, goalWords: "Pass the INSS concurso", tool: "startGoal", topic }),
    ).resolves.toStrictEqual({
      offer: {
        access: "open",
        course: null,
        goal: "Pass the INSS concurso",
        kind: "startGoal",
        topic,
      },
      status: "offered",
    });
  });

  it("starts a new goal from the learner's whole message when the buddy gives no words", async () => {
    const { goal } = await examSetup({ plus: true });

    const message =
      "gostaria de passar no concurso do IBRAM com folga. Me ajude a montar um plano de estudos, analise as questoes passadas.";

    const asked = await askBuddy(goal.id, message);

    await expect(
      offerTutorTool({ ...asked, goalWords: null, tool: "startGoal", topic: "Concurso do IBRAM" }),
    ).resolves.toMatchObject({
      offer: { goal: message, kind: "startGoal", topic: "Concurso do IBRAM" },
      status: "offered",
    });
  });

  it("opens the mistakes notebook while the goal has mistakes to fix", async () => {
    const { goal, library, user } = await setup();
    const asked = await askBuddy(goal.id, "I keep getting the same things wrong");

    await expect(offerTutorTool({ ...asked, tool: "mistakes" })).resolves.toStrictEqual({
      reason: "noMistakes",
      status: "unavailable",
    });

    const [otherSkill, finer, otherGoal] = await Promise.all([
      skillFixture(),
      skillFixture(),
      goalFixture({ userId: user.id }),
    ]);

    const skillId = library.skills[0]?.id ?? null;

    await Promise.all([
      planFixture({ goalId: otherGoal.id, graph: { skills: plannedSkills([otherSkill]) } }),
      lessonSkillFixture({ lessonId: library.lessons[0]?.id ?? "", skillId: finer.id }),
      playableMistakeFixture({ skillId, userId: user.id }),
      playableMistakeFixture({ skillId: finer.id, userId: user.id }),
      mistakeFixture({ skillId, status: "fixed", userId: user.id }),
      playableMistakeFixture({ skillId: otherSkill.id, userId: user.id }),
    ]);

    await completeLessonQuestionAnswer({ ...ANSWER_RUN, ...asked });
    const again = await askBuddy(goal.id, "Can I review my mistakes?");

    await expect(offerTutorTool({ ...again, tool: "mistakes" })).resolves.toStrictEqual({
      offer: { goalId: goal.id, kind: "mistakes" },
      status: "offered",
    });
  });

  it("says the words to say again for a language goal, and that other goals have none", async () => {
    const { goal } = await learnSetup();
    const asked = await askBuddy(goal.id, "How do I improve my pronunciation?");

    await expect(offerTutorTool({ ...asked, tool: "pronunciation" })).resolves.toStrictEqual({
      reason: "notLanguage",
      status: "unavailable",
    });

    const learner = await userFixture();

    const language = await goalFixture({
      kind: "language",
      targetLanguage: "en",
      userId: learner.id,
    });

    await planFixture({ goalId: language.id, graph: { skills: [] } });

    const organization = await organizationFixture();
    const word = await wordFixture({ organizationId: organization.id, targetLanguage: "en" });
    mockSession(learner.id);
    const languageAsked = await askBuddy(language.id, "I want to work on my pronunciation");

    await expect(
      offerTutorTool({ ...languageAsked, tool: "pronunciation" }),
    ).resolves.toStrictEqual({ reason: "nothingDue", status: "unavailable" });

    await Promise.all([
      pronunciationReviewFixture({
        dueAt: NOW,
        language: "en",
        userId: learner.id,
        wordId: word.id,
      }),
      completeLessonQuestionAnswer({ ...ANSWER_RUN, ...languageAsked }),
    ]);

    const again = await askBuddy(language.id, "Pronunciation practice?");

    await expect(offerTutorTool({ ...again, tool: "pronunciation" })).resolves.toStrictEqual({
      offer: { count: 1, goalId: language.id, kind: "pronunciation", words: [word.word] },
      status: "offered",
    });
  });

  it("offers a language goal one of its language's countries without saving it", async () => {
    const { goal } = await learnSetup();
    const asked = await askBuddy(goal.id, "Can I learn Argentine Spanish?");

    await expect(
      offerTutorTool({ ...asked, country: "AR", tool: "variety" }),
    ).resolves.toStrictEqual({ reason: "notLanguage", status: "unavailable" });

    const learner = await userFixture();

    const spanish = await goalFixture({
      kind: "language",
      targetLanguage: "es",
      targetRegion: "UY",
      userId: learner.id,
    });

    await planFixture({ goalId: spanish.id, graph: { skills: [] } });

    mockSession(learner.id);
    const spanishAsked = await askBuddy(spanish.id, "Can I learn Argentine Spanish?");

    await expect(
      offerTutorTool({ ...spanishAsked, country: "PT", tool: "variety" }),
    ).resolves.toStrictEqual({ reason: "countryNotOffered", status: "unavailable" });

    await expect(
      offerTutorTool({ ...spanishAsked, country: "UY", tool: "variety" }),
    ).resolves.toStrictEqual({ reason: "alreadySet", status: "unavailable" });

    await expect(
      offerTutorTool({ ...spanishAsked, country: "ar", tool: "variety" }),
    ).resolves.toStrictEqual({
      offer: {
        goalId: spanish.id,
        kind: "variety",
        languageFlag: "ar",
        targetLanguage: "es",
        targetRegion: "AR",
        taughtRegion: "MX",
      },
      status: "offered",
    });

    await expect(
      db.query.goals.findFirst({ where: { id: spanish.id } }).then(foundRow),
    ).resolves.toMatchObject({ targetRegion: "UY" });
  });

  it("offers content-country and home-country cards without saving either choice", async () => {
    const { goal } = await learnSetup();
    const asked = await askBuddy(goal.id, "I live in Portugal and need Portugal's finance lessons");

    await expect(
      offerTutorTool({ ...asked, country: "PT", tool: "contentCountry" }),
    ).resolves.toMatchObject({
      offer: { country: "PT", goalId: goal.id, kind: "contentCountry" },
      status: "offered",
    });

    await expect(
      offerTutorTool({ ...asked, country: "PT", tool: "homeCountry" }),
    ).resolves.toMatchObject({ offer: { country: "PT", kind: "homeCountry" }, status: "offered" });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentCountry: null });

    const profile = await db.query.userLearningProfiles.findFirst({
      where: { userId: goal.userId },
    });

    expect(profile?.homeCountry ?? null).toBeNull();

    await expect(
      offerTutorTool({ ...asked, country: "XX", tool: "contentCountry" }),
    ).resolves.toMatchObject({ reason: "countryNotOffered", status: "unavailable" });
  });

  it("keeps a country card saved when it still named the lessons' language", async () => {
    const { goal } = await learnSetup();
    const asked = await askBuddy(goal.id, "I live in Portugal and need Portugal's finance lessons");

    await db
      .update(tables.lessonQuestions)
      .set({
        toolOffer: {
          country: "PT",
          countryName: "Portugal",
          goalId: goal.id,
          kind: "contentCountry",
          languageFlag: "pt",
          lessonVariety: { language: "pt", region: "BR" },
        },
      })
      .where(eq(tables.lessonQuestions.id, asked.questionId));

    await completeLessonQuestionAnswer({ ...ANSWER_RUN, ...asked });

    const thread = await getLessonQuestionThread({
      contextKind: "plan",
      target: buddyTarget(goal.id),
    });

    expect(thread.status === "ready" ? thread.thread?.questions : null).toMatchObject([
      {
        toolOffer: {
          country: "PT",
          countryName: "Portugal",
          goalId: goal.id,
          kind: "contentCountry",
          languageFlag: "pt",
        },
      },
    ]);
  });

  it("keeps a notebook card saved when it still counted the open mistakes", async () => {
    const { goal } = await learnSetup();
    const asked = await askBuddy(goal.id, "Can I go over my mistakes?");

    await db
      .update(tables.lessonQuestions)
      .set({ toolOffer: { goalId: goal.id, kind: "mistakes", open: 2 } })
      .where(eq(tables.lessonQuestions.id, asked.questionId));

    await completeLessonQuestionAnswer({ ...ANSWER_RUN, ...asked });

    const thread = await getLessonQuestionThread({
      contextKind: "plan",
      target: buddyTarget(goal.id),
    });

    expect(thread.status === "ready" ? thread.thread?.questions : null).toMatchObject([
      { toolOffer: { goalId: goal.id, kind: "mistakes" } },
    ]);
  });

  it("keeps an essay card saved with its old lock and says how many lessons apart it comes", async () => {
    const { goal } = await learnSetup();
    const asked = await askBuddy(goal.id, "Can I practice the essay?");

    await db
      .update(tables.lessonQuestions)
      .set({
        toolOffer: {
          access: "plusRequired",
          cadence: "biweekly",
          goalId: goal.id,
          kind: "essay",
          subject: "Redação",
          subjectKey: "redacao",
        },
      })
      .where(eq(tables.lessonQuestions.id, asked.questionId));

    await completeLessonQuestionAnswer({ ...ANSWER_RUN, ...asked });

    const thread = await getLessonQuestionThread({
      contextKind: "plan",
      target: buddyTarget(goal.id),
    });

    expect(thread.status === "ready" ? thread.thread?.questions[0]?.toolOffer : null).toStrictEqual(
      {
        cadence: "biweekly",
        goalId: goal.id,
        kind: "essay",
        lessonsBetween: 30,
        subject: "Redação",
        subjectKey: "redacao",
      },
    );
  });
});

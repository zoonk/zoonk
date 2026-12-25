import { randomUUID } from "node:crypto";
import { del, list } from "@vercel/blob";
import { auth } from "@zoonk/auth";
import { deleteUserDependenciesBeforeAuthDelete } from "@zoonk/auth/account-deletion";
import {
  copyStoredCourseWeights,
  recordCourseWeights,
} from "@zoonk/core/goals/course-weights-research";
import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { loadGoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { loadLessonSpecInputs } from "@zoonk/core/library/curriculum/lesson-spec-inputs";
import {
  findReusableCurriculum,
  saveExamSkillGraph,
} from "@zoonk/core/library/curriculum/reusable-curriculum";
import { findExplanationGoFurther } from "@zoonk/core/library/explanations/save-explanation";
import { registerServerSinks } from "@zoonk/core/server-sinks";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { feedbackFixture } from "@zoonk/testing/fixtures/feedback";
import { goalUnderstandingFixture } from "@zoonk/testing/fixtures/goal-understandings";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  attemptFixture,
  learnerSkillFixture,
  mistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { chapterSkillFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  catalogCourseFixture,
  privateCourseFixture,
} from "@zoonk/testing/fixtures/library-courses";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  answerExplanationFixture,
  libraryStepFixture,
  mediaAssetFixture,
} from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import {
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceChangeNoticeFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as deleteAccount } from "./route";

const PRIVATE_STORE = "https://store.private.blob.vercel-storage.com";

const SHARED: CurriculumScope = {
  generalGoal: "Public servant exam",
  language: "en",
  ownerId: null,
  targetLanguage: null,
  teamId: null,
};

const provenance = { generatedAt: new Date(), model: "test/model", promptVersion: "v1" };

const MOCK_FINISHED_AT = new Date("2026-09-20T15:42:17.123Z");
const RESULT_REPORTED_AT = new Date("2026-11-10T21:07:33.789Z");
const FEEDBACK = "The timer froze on question 12";

const COURSE_WEIGHTS_TARGET = {
  course: "Direito",
  exam: "Test Exam",
  institution: "UnB",
  key: "course:direito|unb",
  subjects: ["Test subject"],
  year: 2026,
};

type Learner = Awaited<ReturnType<typeof userFixture>>;

function toCookieHeaders(responseHeaders: Headers) {
  const cookie = responseHeaders
    .getSetCookie()
    .map((setCookie) => setCookie.split(";")[0])
    .join("; ");

  return new Headers({ cookie });
}

async function deleteOwnAccount(learner: Learner) {
  const signIn = await auth.api.signInEmail({
    body: { email: learner.email, password: learner.password },
    returnHeaders: true,
  });

  vi.mocked(headers).mockResolvedValue(
    toCookieHeaders(signIn.headers) as Awaited<ReturnType<typeof headers>>,
  );

  const response = await deleteAccount(
    new NextRequest("http://localhost/v1/me", { body: "{}", method: "DELETE" }),
  );

  expect(response.status).toBe(200);
}

async function askGeneralQuestion(userId: string) {
  const [skill, organization] = await Promise.all([skillFixture(), aiOrganizationFixture()]);
  const course = await courseFixture({ organizationId: organization.id, visibility: "public" });
  const relatedQuestions = ["What is an index fund?", "Why do stocks fall?"];

  const [goal, lesson] = await Promise.all([
    goalFixture({
      details: { relatedQuestions },
      kind: "explain",
      primaryCourseId: course.id,
      userId,
    }),
    libraryLessonFixture({
      contentStatus: "completed",
      goFurtherCourseId: course.id,
      level: "overview",
      relatedQuestions,
    }),
  ]);

  const plan = await planFixture({ goalId: goal.id });

  await Promise.all([
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    planItemFixture({ lessonId: lesson.id, planId: plan.id, position: 0, skillId: skill.id }),
  ]);

  return { course, lessonId: lesson.id, skill };
}

async function studyLaw({ chapterId, userId }: { chapterId: string; userId: string }) {
  const [goal, law] = await Promise.all([
    goalFixture({ prompt: "Lei 8.112", title: "Lei 8.112", userId }),
    sourceFixture({
      extractedText:
        "Art. 13. A posse do servidor público ocorre no prazo de trinta dias. Art. 15. O exercício do servidor público começa em quinze dias contados da posse.",
      title: "Lei nº 8.112, de 11 de dezembro de 1990",
    }),
  ]);

  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    description: "Prazos da posse e do exercício do servidor público",
    homeChapterId: chapterId,
    title: "Posse e exercício do servidor público",
  });

  const plan = await planFixture({ goalId: goal.id });

  await Promise.all([
    chapterLessonFixture({ chapterId, lessonId: lesson.id }),
    libraryStepFixture({ lessonId: lesson.id, sourceId: law.id }),
    planItemFixture({ lessonId: lesson.id, planId: plan.id }),
    learnerSourceFixture({ goalId: goal.id, origin: "research", sourceId: law.id, userId }),
  ]);

  return { law, lesson };
}

async function prepareForExam({
  courseId,
  lessonId,
  skillId,
  userId,
}: {
  courseId: string;
  lessonId: string;
  skillId: string;
  userId: string;
}) {
  const notice = await sourceFixture({ title: "Edital do concurso" });
  const blueprint = await examBlueprintFixture({ sourceId: notice.id });

  const goal = await goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId });

  const [plan, changeNotice, cutoff, pastQuestion] = await Promise.all([
    planFixture({ goalId: goal.id }),
    sourceChangeNoticeFixture({ examBlueprintId: blueprint.id, sourceId: notice.id }),
    db
      .insert(tables.targetCutoffs)
      .values({
        examBlueprintId: blueprint.id,
        model: "test/model",
        promptVersion: "v1",
        runId: randomUUID(),
        score: 712.4,
        status: "found",
        targetKey: "medicina ufmg",
        year: 2026,
      })
      .returning()
      .then(foundRow),
    itemFixture({ examBlueprintId: blueprint.id, skillId, sourceId: notice.id }),
  ]);

  const reviewFlag = foundRow(
    await db
      .insert(tables.contentReviewFlags)
      .values({ lessonId, noticeId: changeNotice.id })
      .returning(),
  );

  const inputs = await loadGoalCurriculumInputs(goal.id);

  if (!inputs) {
    throw new Error("The exam goal's curriculum inputs couldn't be read.");
  }

  await saveExamSkillGraph({
    graph: {
      skills: [
        {
          area: "Law",
          courseIds: [courseId],
          lessons: 2,
          name: "Know the deadlines",
          round: 0,
          skillId,
          weight: 2,
        },
      ],
    },
    inputs,
    provenance: { ...provenance, runId: randomUUID() },
    scope: SHARED,
  });

  await recordCourseWeights({
    finding: {
      edition: "SISU 2026",
      source: { title: "Pesos", url: "https://www.unb.br/pesos" },
      status: "found",
      weights: [2],
    },
    goalId: goal.id,
    lookup: { ...COURSE_WEIGHTS_TARGET, examBlueprintId: blueprint.id },
    provenance: { ...provenance, runId: randomUUID() },
  });

  return { blueprint, changeNotice, cutoff, goal, notice, pastQuestion, plan, reviewFlag };
}

async function logEvaluationRuns({ goalId, userId }: { goalId: string; userId: string }) {
  registerServerSinks();

  const run = {
    answers: { reuse: { probability: 0.9, type: "boolean" as const } },
    distinctId: userId,
    goalId,
    latencyMs: 120,
    model: "typesafe-ai/jev",
    promptVersion: "v1",
    requestedModel: "typesafe-ai/jev",
    runId: randomUUID(),
  };

  const shared = { inputHash: `shared-${randomUUID()}`, task: "library-identity-decision" };
  const personal = { inputHash: `personal-${randomUUID()}`, task: "question-generality" };

  await globalThis.zoonkEvaluationRunSink?.({
    ...run,
    ...shared,
    contentScope: "shared",
    input: { SUBJECT: "Prazos de posse" },
  });

  await globalThis.zoonkEvaluationRunSink?.({
    ...run,
    ...personal,
    contentScope: "personal",
    input: { QUESTION: "Can I take office after 40 days if I'm sick?" },
  });

  return { personalHash: personal.inputHash, sharedHash: shared.inputHash };
}

async function learnerWithSharedContent() {
  const created = await userFixture();

  // Signing in with an emailed code verifies the address, so its newsletter row is theirs to delete.
  await db.update(tables.users).set({ emailVerified: true }).where(eq(tables.users.id, created.id));
  const learner = { ...created, emailVerified: true };
  const userId = learner.id;

  const [catalog, skill, prerequisite, organization] = await Promise.all([
    catalogCourseFixture({ lessonCounts: [1] }),
    skillFixture(),
    skillFixture(),
    aiOrganizationFixture(),
  ]);

  const chapter = catalog.chapters[0];
  const lesson = catalog.lessons[0]?.[0];

  if (!chapter || !lesson) {
    throw new Error("The catalog course has no lesson.");
  }

  const [picture, audio, word] = await Promise.all([
    mediaAssetFixture({ url: "https://public.blob.vercel-storage.com/library/images/a.webp" }),
    mediaAssetFixture({
      kind: "audio",
      url: "https://public.blob.vercel-storage.com/library/audio/a.mp3",
    }),
    wordFixture({
      audioUrl: "https://public.blob.vercel-storage.com/library/audio/word.mp3",
      organizationId: organization.id,
    }),
  ]);

  const step = await libraryStepFixture({
    lessonId: lesson.id,
    mediaAssetId: picture.id,
    skillId: skill.id,
  });

  const [item, stepExplanation, optionPicture, sharedAnswer, mindMap, scenario] = await Promise.all(
    [
      itemFixture({ mediaAssetId: picture.id, skillId: skill.id }),
      answerExplanationFixture({ stepId: step.id }),
      db
        .insert(tables.stepOptionPictures)
        .values({ mediaAssetId: picture.id, optionId: "a", stepId: step.id })
        .returning()
        .then(foundRow),
      db
        .insert(tables.tutorSharedAnswers)
        .values({
          answer: "Because the index is a basket.",
          model: "test/model",
          promptVersion: "v1",
          question: "Explain it more simply",
          runId: randomUUID(),
          stepId: step.id,
          suggestion: "simpler",
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.chapterMindMaps)
        .values({
          chapterId: chapter.id,
          imageUrl: "https://public.blob.vercel-storage.com/library/mind-maps/map.webp",
          language: "en",
          status: "completed",
        })
        .returning()
        .then(foundRow),
      db
        .insert(tables.conversationScenarios)
        .values({
          chapterId: chapter.id,
          content: { character: "A shop owner" },
          level: "A2",
          model: "test/model",
          promptVersion: "v1",
          runId: randomUUID(),
        })
        .returning()
        .then(foundRow),
      skillPrerequisiteFixture({ prerequisiteId: prerequisite.id, skillId: skill.id }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id }),
    ],
  );

  const itemExplanation = await answerExplanationFixture({ itemId: item.id });

  const [exam, law, quick, publicUpload, privateCourse, privateSkill] = await Promise.all([
    prepareForExam({ courseId: catalog.course.id, lessonId: lesson.id, skillId: skill.id, userId }),
    studyLaw({ chapterId: chapter.id, userId }),
    askGeneralQuestion(userId),
    sourceFixture({
      blobUrl: `${PRIVATE_STORE}/sources/${userId}/edital.pdf`,
      kind: "upload",
      title: "Edital uploaded",
    }),
    privateCourseFixture({ lessonCounts: [1], ownerId: userId }),
    skillFixture({ ownerId: userId, visibility: "private" }),
  ]);

  const [privatePicture, privateUpload, privateBlueprint] = await Promise.all([
    mediaAssetFixture({
      ownerId: userId,
      url: `${PRIVATE_STORE}/images/${userId}/course.webp`,
      visibility: "private",
    }),
    sourceFixture({
      blobUrl: `${PRIVATE_STORE}/sources/${userId}/slides.pdf`,
      kind: "upload",
      ownerId: userId,
      title: "My class slides",
      visibility: "private",
    }),
    examBlueprintFixture({ ownerId: userId, visibility: "private" }),
  ]);

  const session = await studySessionFixture({ goalId: exam.goal.id, userId });

  const thread = foundRow(
    await db
      .insert(tables.lessonQuestionThreads)
      .values({ libraryLessonId: lesson.id, userId })
      .returning(),
  );

  const mock = foundRow(
    await db
      .insert(tables.mockExams)
      .values({
        conditions: {},
        examBlueprintId: exam.blueprint.id,
        finishedAt: MOCK_FINISHED_AT,
        goalId: exam.goal.id,
        sectionStartedAt: MOCK_FINISHED_AT,
        status: "finished",
        userId,
      })
      .returning(),
  );

  const aiCallRunId = randomUUID();

  const [attempt, evaluationRuns, mockAttempt, feedback, signedOutFeedback] = await Promise.all([
    attemptFixture({ itemId: item.id, skillId: skill.id, stepId: step.id, userId }),
    logEvaluationRuns({ goalId: exam.goal.id, userId }),
    attemptFixture({
      answeredAt: MOCK_FINISHED_AT,
      durationMs: 95_000,
      isCorrect: false,
      itemId: exam.pastQuestion.id,
      mockExamId: mock.id,
      userId,
    }),
    feedbackFixture({ email: learner.email, message: FEEDBACK, userId }),
    feedbackFixture({ email: learner.email.toUpperCase(), message: FEEDBACK }),
    db
      .insert(tables.newsletterSubscribers)
      .values({ email: learner.email.toLowerCase(), locale: "en", source: "blog" })
      .returning()
      .then(foundRow),
    attemptFixture({
      answeredAt: new Date("2026-09-01T10:00:00Z"),
      isCorrect: false,
      itemId: item.id,
      userId,
    }),
    planItemFixture({
      chapterId: chapter.id,
      lessonId: lesson.id,
      planId: exam.plan.id,
      skillId: skill.id,
    }),
    studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id }),
    learnerSkillFixture({ skillId: skill.id, userId }),
    learnerSkillFixture({ skillId: privateSkill.id, userId }),
    itemFixture({ skillId: privateSkill.id }),
    mistakeFixture({ itemId: item.id, skillId: skill.id, stepId: step.id, userId }),
    memoryFactFixture({ userId }),
    goalUnderstandingFixture({
      goal: "passar no concurso para direito na unb, tenho 17 anos",
      result: {
        followUps: [],
        goals: [
          {
            countryDependent: true,
            kind: "exam",
            subject: "Direito",
            subjectIsDiscipline: false,
            title: "Passar",
          },
        ],
        route: "goals",
      },
      userId,
    }),
    learnerSourceFixture({ origin: "upload", sourceId: publicUpload.id, userId }),
    learnerSourceFixture({ origin: "upload", sourceId: privateUpload.id, userId }),
    db
      .insert(tables.stepExampleLines)
      .values({
        contextKey: "facts-1",
        model: "test/model",
        promptVersion: "v1",
        runId: randomUUID(),
        stepId: step.id,
        text: "Like the basket of fruit you buy every week.",
        userId,
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.lessonQuestions)
      .values({
        answer: "Because the index is a basket.",
        contextKind: "step",
        contextSnapshot: {},
        libraryStepId: step.id,
        question: "Explain it more simply",
        requestFingerprint: "fingerprint",
        requestId: randomUUID(),
        sharedAnswerId: sharedAnswer.id,
        status: "completed",
        suggestion: "simpler",
        threadId: thread.id,
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.examResults)
      .values({
        estimateHigh: 700,
        estimateLow: 640,
        examBlueprintId: exam.blueprint.id,
        examName: "Test Exam",
        goalId: exam.goal.id,
        reportedAt: RESULT_REPORTED_AT,
        scale: "irt",
        score: 690,
        userId,
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.pronunciationReviews)
      .values({ language: "es", userId, userLanguage: "en", wordId: word.id })
      .returning()
      .then(foundRow),
    db
      .insert(tables.aiCalls)
      .values({
        contentScope: "shared",
        goalId: exam.goal.id,
        latencyMs: 300,
        model: "openai/gpt-6-sol",
        promptVersion: "v1",
        provider: "openai",
        requestedModel: "openai/gpt-6-sol",
        runId: aiCallRunId,
        task: "course-outline",
        userId,
      })
      .returning()
      .then(foundRow),
  ]);

  return {
    aiCallRunId,
    feedbackIds: [feedback.id, signedOutFeedback.id],
    learner,
    personal: {
      attemptId: attempt.id,
      evaluationRunHash: evaluationRuns.personalHash,
      goalIds: [exam.goal.id],
      mockAttemptId: mockAttempt.id,
      mockId: mock.id,
      privateBlueprintId: privateBlueprint.id,
      privateChapterIds: privateCourse.chapters.map((privateChapter) => privateChapter.id),
      privateCourseId: privateCourse.course.id,
      privateLessonIds: privateCourse.lessons.flat().map((privateLesson) => privateLesson.id),
      privatePicture,
      privateSkillId: privateSkill.id,
      privateUpload,
      threadId: thread.id,
    },
    shared: {
      audio,
      catalog,
      chapter,
      evaluationRunHash: evaluationRuns.sharedHash,
      exam,
      item,
      itemExplanation,
      law,
      lesson,
      mindMap,
      optionPicture,
      picture,
      prerequisite,
      publicUpload,
      quick,
      scenario,
      sharedAnswer,
      skill,
      step,
      stepExplanation,
      word,
    },
  };
}

type Built = Awaited<ReturnType<typeof learnerWithSharedContent>>;

async function learnerWithKeptRecords() {
  const [learner, blueprint, skill] = await Promise.all([
    userFixture(),
    examBlueprintFixture(),
    skillFixture(),
  ]);

  const userId = learner.id;

  const [goal, item] = await Promise.all([
    goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId }),
    itemFixture({ examBlueprintId: blueprint.id, skillId: skill.id }),
  ]);

  const mock = foundRow(
    await db
      .insert(tables.mockExams)
      .values({
        conditions: {},
        examBlueprintId: blueprint.id,
        finishedAt: MOCK_FINISHED_AT,
        goalId: goal.id,
        sectionStartedAt: MOCK_FINISHED_AT,
        status: "finished",
        userId,
      })
      .returning(),
  );

  const [feedback] = await Promise.all([
    feedbackFixture({ email: learner.email, message: FEEDBACK, userId }),
    attemptFixture({ answeredAt: MOCK_FINISHED_AT, itemId: item.id, mockExamId: mock.id, userId }),
    db
      .insert(tables.examResults)
      .values({
        estimateHigh: 700,
        estimateLow: 640,
        examBlueprintId: blueprint.id,
        examName: "Test Exam",
        goalId: goal.id,
        reportedAt: RESULT_REPORTED_AT,
        scale: "irt",
        score: 690,
        userId,
      })
      .returning()
      .then(foundRow),
  ]);

  return { blueprintId: blueprint.id, feedbackId: feedback.id, itemId: item.id, learner };
}

function storeFolders(built: Built) {
  const userId = built.learner.id;

  return {
    [`audio/${userId}/`]: [],
    [`images/${userId}/`]: [built.personal.privatePicture.url],
    [`sources/${userId}/`]: [
      built.personal.privateUpload.blobUrl,
      built.shared.publicUpload.blobUrl,
    ],
  } as Record<string, (string | null)[]>;
}

function mockPrivateStore(built: Built) {
  const folders = storeFolders(built);

  vi.mocked(list).mockImplementation(
    async (options) =>
      ({
        blobs: (folders[options?.prefix ?? ""] ?? []).map((url) => ({ url })),
        hasMore: false,
      }) as unknown as Awaited<ReturnType<typeof list>>,
  );
}

async function expectSharedContentKept({ aiCallRunId, shared }: Built) {
  const { catalog, exam, law, quick } = shared;

  await expect(
    Promise.all([
      db.$count(
        tables.courses,
        matching.courses({ id: { in: [catalog.course.id, quick.course.id] } }),
      ),
      db.$count(tables.chapters, eq(tables.chapters.id, shared.chapter.id)),
      db.$count(
        tables.lessons,
        matching.lessons({ id: { in: [shared.lesson.id, law.lesson.id, quick.lessonId] } }),
      ),
      db.$count(tables.courseChapters, eq(tables.courseChapters.chapterId, shared.chapter.id)),
      db.$count(tables.chapterLessons, eq(tables.chapterLessons.chapterId, shared.chapter.id)),
      db.$count(
        tables.skills,
        matching.skills({ id: { in: [shared.skill.id, shared.prerequisite.id, quick.skill.id] } }),
      ),
      db.$count(tables.skillPrerequisites, eq(tables.skillPrerequisites.skillId, shared.skill.id)),
      db.$count(tables.lessonSkills, eq(tables.lessonSkills.lessonId, shared.lesson.id)),
      db.$count(tables.chapterSkills, eq(tables.chapterSkills.chapterId, shared.chapter.id)),
      db.$count(
        tables.steps,
        matching.steps({ lessonId: { in: [shared.lesson.id, law.lesson.id] } }),
      ),
      db.$count(tables.stepOptionPictures, eq(tables.stepOptionPictures.stepId, shared.step.id)),
      db.$count(
        tables.tutorSharedAnswers,
        eq(tables.tutorSharedAnswers.id, shared.sharedAnswer.id),
      ),
      db.$count(
        tables.answerExplanations,
        matching.answerExplanations({
          id: { in: [shared.itemExplanation.id, shared.stepExplanation.id] },
        }),
      ),
      db.$count(
        tables.items,
        matching.items({ id: { in: [shared.item.id, exam.pastQuestion.id] } }),
      ),
      db.$count(
        tables.mediaAssets,
        matching.mediaAssets({ id: { in: [shared.picture.id, shared.audio.id] } }),
      ),
      db.$count(tables.chapterMindMaps, eq(tables.chapterMindMaps.id, shared.mindMap.id)),
      db.$count(
        tables.conversationScenarios,
        eq(tables.conversationScenarios.id, shared.scenario.id),
      ),
      db.$count(tables.words, eq(tables.words.id, shared.word.id)),
      db.$count(
        tables.sources,
        matching.sources({ id: { in: [exam.notice.id, law.law.id, shared.publicUpload.id] } }),
      ),
      db.$count(tables.examBlueprints, eq(tables.examBlueprints.id, exam.blueprint.id)),
      db.$count(
        tables.sourceChangeNotices,
        eq(tables.sourceChangeNotices.id, exam.changeNotice.id),
      ),
      db.$count(tables.contentReviewFlags, eq(tables.contentReviewFlags.id, exam.reviewFlag.id)),
      db.$count(tables.targetCutoffs, eq(tables.targetCutoffs.id, exam.cutoff.id)),
      db.$count(
        tables.examSkillGraphs,
        eq(tables.examSkillGraphs.examBlueprintId, exam.blueprint.id),
      ),
      db.$count(
        tables.examCourseWeights,
        eq(tables.examCourseWeights.examBlueprintId, exam.blueprint.id),
      ),
    ]),
  ).resolves.toStrictEqual([
    2, 1, 3, 1, 2, 3, 1, 1, 1, 2, 1, 1, 2, 2, 2, 1, 1, 1, 3, 1, 1, 1, 1, 1, 1,
  ]);

  await expect(
    db.query.steps.findFirst({ where: { id: shared.step.id } }).then(foundRow),
  ).resolves.toMatchObject({ mediaAssetId: shared.picture.id, skillId: shared.skill.id });

  await expect(
    db.query.items.findFirst({ where: { id: exam.pastQuestion.id } }).then(foundRow),
  ).resolves.toMatchObject({ examBlueprintId: exam.blueprint.id, sourceId: exam.notice.id });

  await expect(
    db.$count(tables.evaluationRuns, eq(tables.evaluationRuns.inputHash, shared.evaluationRunHash)),
  ).resolves.toBe(1);

  await expect(
    db.query.aiCalls.findFirst({ where: { runId: aiCallRunId } }).then(foundRow),
  ).resolves.toMatchObject({ goalId: null, userId: null });
}

async function expectReusableByAnotherLearner({ shared }: Built) {
  const other = await userFixture();

  const goal = await goalFixture({
    examBlueprintId: shared.exam.blueprint.id,
    kind: "exam",
    userId: other.id,
  });

  await planFixture({ goalId: goal.id });
  const inputs = await loadGoalCurriculumInputs(goal.id);

  if (!inputs) {
    throw new Error("The second learner's curriculum inputs couldn't be read.");
  }

  await expect(findReusableCurriculum({ inputs, scope: SHARED })).resolves.toMatchObject({
    idsByKey: { [shared.skill.id]: shared.skill.id },
    primaryCourseId: null,
  });

  await expect(
    copyStoredCourseWeights({
      goalId: goal.id,
      lookup: { ...COURSE_WEIGHTS_TARGET, examBlueprintId: shared.exam.blueprint.id },
    }),
  ).resolves.toBe(true);

  await expect(findExplanationGoFurther(shared.quick.lessonId)).resolves.toStrictEqual({
    courseId: shared.quick.course.id,
    relatedQuestions: ["What is an index fund?", "Why do stocks fall?"],
  });

  const spec = await loadLessonSpecInputs(shared.law.lesson.id);

  expect(spec?.prompt.sources).toContain(
    "A posse do servidor público ocorre no prazo de trinta dias",
  );
}

async function expectPersonalDataGone({ learner, personal }: Built) {
  await expect(
    Promise.all([
      db.$count(tables.users, eq(tables.users.id, learner.id)),
      db.$count(tables.goals, eq(tables.goals.userId, learner.id)),
      db.$count(tables.plans, matching.plans({ goalId: { in: [...personal.goalIds] } })),
      db.$count(tables.attempts, eq(tables.attempts.id, personal.attemptId)),
      db.$count(tables.mistakes, eq(tables.mistakes.userId, learner.id)),
      db.$count(tables.learnerSkills, eq(tables.learnerSkills.userId, learner.id)),
      db.$count(tables.studySessions, eq(tables.studySessions.userId, learner.id)),
      db.$count(tables.stepExampleLines, eq(tables.stepExampleLines.userId, learner.id)),
      db.$count(
        tables.lessonQuestionThreads,
        eq(tables.lessonQuestionThreads.id, personal.threadId),
      ),
      db.$count(tables.memoryFacts, eq(tables.memoryFacts.userId, learner.id)),
      db.$count(tables.mockExams, eq(tables.mockExams.id, personal.mockId)),
      db.$count(tables.examResults, eq(tables.examResults.userId, learner.id)),
      db.$count(tables.learnerSources, eq(tables.learnerSources.userId, learner.id)),
      db.$count(tables.pronunciationReviews, eq(tables.pronunciationReviews.userId, learner.id)),
      db.$count(tables.courses, eq(tables.courses.id, personal.privateCourseId)),
      db.$count(
        tables.chapters,
        matching.chapters({ id: { in: [...personal.privateChapterIds] } }),
      ),
      db.$count(tables.lessons, matching.lessons({ id: { in: [...personal.privateLessonIds] } })),
      db.$count(tables.skills, eq(tables.skills.id, personal.privateSkillId)),
      db.$count(tables.items, eq(tables.items.skillId, personal.privateSkillId)),
      db.$count(tables.mediaAssets, eq(tables.mediaAssets.id, personal.privatePicture.id)),
      db.$count(tables.sources, eq(tables.sources.id, personal.privateUpload.id)),
      db.$count(tables.examBlueprints, eq(tables.examBlueprints.id, personal.privateBlueprintId)),
      db.$count(
        tables.evaluationRuns,
        eq(tables.evaluationRuns.inputHash, personal.evaluationRunHash),
      ),
      db.$count(tables.goalUnderstandings, eq(tables.goalUnderstandings.userId, learner.id)),
      db.$count(
        tables.newsletterSubscribers,
        eq(tables.newsletterSubscribers.email, learner.email.toLowerCase()),
      ),
    ]),
  ).resolves.toStrictEqual(Array.from({ length: 25 }, () => 0));
}

async function expectAnonymousRecordsKept({ feedbackIds, learner, personal, shared }: Built) {
  const { blueprint, goal, pastQuestion } = shared.exam;
  const columns = { id: false } as const;

  const [firstAnswers, mockAnswers, results] = await Promise.all([
    db.query.anonymousFirstAnswers.findMany({
      columns,
      where: { itemId: { in: [shared.item.id, pastQuestion.id] } },
    }),
    db.query.anonymousMockAnswers.findMany({ where: { examBlueprintId: blueprint.id } }),
    db.query.anonymousExamResults.findMany({ columns, where: { examBlueprintId: blueprint.id } }),
  ]);

  expect(
    firstAnswers.toSorted((first, second) => first.itemId.localeCompare(second.itemId)),
  ).toStrictEqual(
    [
      { isCorrect: false, itemId: shared.item.id },
      { isCorrect: false, itemId: pastQuestion.id },
    ].toSorted((first, second) => first.itemId.localeCompare(second.itemId)),
  );

  expect(mockAnswers).toStrictEqual([
    {
      durationMs: 95_000,
      examBlueprintId: blueprint.id,
      finishedOn: new Date("2026-09-20T00:00:00Z"),
      id: expect.any(String),
      learnerKey: expect.any(String),
      mockKey: expect.any(String),
    },
  ]);

  expect(results).toStrictEqual([
    {
      estimateHigh: 700,
      estimateLow: 640,
      examBlueprintId: blueprint.id,
      maxScore: null,
      reportedOn: new Date("2026-11-10T00:00:00Z"),
      scale: "irt",
      score: 690,
    },
  ]);

  const kept = JSON.stringify([firstAnswers, mockAnswers, results]);

  for (const id of [
    learner.id,
    goal.id,
    personal.mockId,
    personal.attemptId,
    personal.mockAttemptId,
  ]) {
    expect(kept).not.toContain(id);
  }

  expect(mockAnswers[0]?.id.charAt(14)).toBe("4");

  await expect(
    db.query.feedback.findMany({
      columns: { email: true, message: true, userId: true },
      where: { id: { in: [...feedbackIds] } },
    }),
  ).resolves.toStrictEqual([
    { email: null, message: FEEDBACK, userId: null },
    { email: null, message: FEEDBACK, userId: null },
  ]);
}

function listDeletedFiles(): string[] {
  return vi
    .mocked(del)
    .mock.calls.flatMap(([urls]) => (Array.isArray(urls) ? urls : [urls]))
    .toSorted((first, second) => first.localeCompare(second));
}

describe("deleting a learner", () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_private");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("keeps every shared thing their study made and removes everything personal when the learner deletes their account (DELETE /v1/me)", async () => {
    const built = await learnerWithSharedContent();
    mockPrivateStore(built);

    await deleteOwnAccount(built.learner);

    await expectPersonalDataGone(built);
    await expectSharedContentKept(built);
    await expectAnonymousRecordsKept(built);

    expect(listDeletedFiles()).toStrictEqual(
      [built.personal.privatePicture.url, built.personal.privateUpload.blobUrl].toSorted(
        (first, second) => (first ?? "").localeCompare(second ?? ""),
      ),
    );

    await expectReusableByAnotherLearner(built);
  });

  it("counts the learner once in what everyone keeps when their deletion is retried", async () => {
    const { blueprintId, feedbackId, itemId, learner } = await learnerWithKeptRecords();
    vi.mocked(list).mockResolvedValue({ blobs: [], hasMore: false } as never);

    await deleteUserDependenciesBeforeAuthDelete(learner);
    await deleteOwnAccount(learner);

    await expect(
      Promise.all([
        db.$count(tables.users, eq(tables.users.id, learner.id)),
        db.$count(tables.anonymousFirstAnswers, eq(tables.anonymousFirstAnswers.itemId, itemId)),
        db.$count(
          tables.anonymousMockAnswers,
          eq(tables.anonymousMockAnswers.examBlueprintId, blueprintId),
        ),
        db.$count(
          tables.anonymousExamResults,
          eq(tables.anonymousExamResults.examBlueprintId, blueprintId),
        ),
        db.$count(
          tables.feedback,
          matching.feedback({ email: { isNull: true }, id: feedbackId, userId: { isNull: true } }),
        ),
      ]),
    ).resolves.toStrictEqual([0, 1, 1, 1, 1]);
  });
});

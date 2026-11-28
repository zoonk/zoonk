import { challengePlanFixture } from "@zoonk/ai/tasks/challenge/_test-utils/challenge-plan";
import { draftEmptyScript } from "@zoonk/ai/tasks/challenge/assemble-challenge-case";
import { generateChallengePlan } from "@zoonk/ai/tasks/challenge/challenge-plan";
import { generateChallengeScript } from "@zoonk/ai/tasks/challenge/challenge-script";
import { generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { generatePlacementItems } from "@zoonk/ai/tasks/items/placement-items";
import { classifyWorkField } from "@zoonk/ai/tasks/items/work-field";
import { generateConversationScenario } from "@zoonk/ai/tasks/language/conversation-scenario";
import { checkChallengeQuality } from "@zoonk/ai/tasks/quality/challenge-quality-check";
import { generateStepVariant } from "@zoonk/ai/tasks/variants/step-variant";
import { requestClaimQuestionsFor } from "@zoonk/core/lookahead/claim-questions";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHook, sleep } from "workflow";
import { start } from "workflow/api";
import { mockHookConflict } from "../../../mocks/workflow";
import { taskResult } from "../_test-utils/recorded-outputs";
import { callContentWorkflow } from "../calls/call-content-workflow";
import { courseOutlineWorkflow } from "../courses/course-outline-workflow";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { sessionPreparationWorkflow } from "./session-preparation-workflow";

vi.mock("@zoonk/core/lookahead/claim-questions", { spy: true });

const TIME_ZONE = "UTC";

function graphSkill(area: string, skillId: string) {
  return { area, lessons: 1, name: skillId, phase: 0, skillId };
}

function writePlacementQuestions() {
  vi.mocked(generatePlacementItems).mockImplementation(async (params) =>
    taskResult({
      skills: params.skills.map((skill) => ({
        quick: Array.from({ length: skill.quickCount }, (_, index) => ({
          context: null,
          difficulty: "medium" as const,
          fixedOrder: false,
          format: "multipleChoice" as const,
          image: null,
          options: [
            { isCorrect: true, misconception: null, reason: "Right.", text: "O nucléolo" },
            {
              isCorrect: false,
              misconception: "Troca as estruturas",
              reason: "No.",
              text: "A carioteca",
            },
          ],
          question: `Onde se formam os ribossomos? (${index})`,
          visual: null,
        })),
        taps: Array.from({ length: skill.tapCount }, (_, index) => ({
          difficulty: "medium" as const,
          format: "order" as const,
          question: `Ordene a síntese de proteínas. (${index})`,
          reason: "Cada etapa depende da anterior.",
          steps: ["Transcrição", "Saída do RNA", "Tradução", "Dobramento"],
        })),
      })),
    }),
  );
}

async function nurseWithWrittenLessons() {
  const user = await userFixture();
  const today = getDateInTimeZone({ date: new Date(), timeZone: TIME_ZONE });

  const [goal, chapter, skill] = await Promise.all([
    goalFixture({ details: { purpose: "work", role: "ICU nurse" }, userId: user.id }),
    libraryChapterFixture({ tools: [{ essential: true, name: "Python" }] }),
    skillFixture(),
  ]);

  const [plan, session, taught, challenge] = await Promise.all([
    planFixture({ goalId: goal.id, settings: { tools: [{ choice: "none", name: "Python" }] } }),
    studySessionFixture({ goalId: goal.id, localDate: today, userId: user.id }),
    playableLessonFixture({ steps: ["explanation"] }),
    playableLessonFixture({
      lesson: {
        spec: {
          kind: "challenge",
          skills: [{ description: null, name: "Doses" }],
          variant: "work",
        },
      },
      steps: ["challenge"],
    }),
  ]);

  await Promise.all([
    lessonSkillFixture({ lessonId: taught.lesson.id, skillId: skill.id }),
    studySessionBlockFixture({ lessonId: taught.lesson.id, position: 0, sessionId: session.id }),
    studySessionBlockFixture({ lessonId: challenge.lesson.id, position: 1, sessionId: session.id }),
    planItemFixture({
      chapterId: chapter.id,
      lessonId: taught.lesson.id,
      planId: plan.id,
      position: 0,
    }),
    planItemFixture({
      chapterId: chapter.id,
      lessonId: challenge.lesson.id,
      planId: plan.id,
      position: 1,
    }),
  ]);

  vi.mocked(classifyWorkField).mockResolvedValue(taskResult({ field: "nursing" as const }));
  vi.mocked(generateChallengePlan).mockResolvedValue(taskResult(challengePlanFixture()));

  vi.mocked(generateChallengeScript).mockResolvedValue(
    taskResult(draftEmptyScript(challengePlanFixture())),
  );

  vi.mocked(checkChallengeQuality).mockResolvedValue(taskResult({ findings: [] }));

  vi.mocked(generateStepVariant).mockResolvedValue(
    taskResult({
      exampleLineIdea: null,
      explore: null,
      image: null,
      kind: "explanation" as const,
      text: "Here's what `python --version` prints: `Python 3.13.1`.",
      title: "What the terminal shows",
      visual: null,
    }),
  );

  vi.mocked(generateItems).mockResolvedValue(
    taskResult({
      items: [
        {
          context: "A patient's chart shows two doses a day.",
          difficulty: "easy" as const,
          fixedOrder: false,
          format: "multipleChoice" as const,
          image: null,
          options: [
            { isCorrect: true, misconception: null, reason: "Right.", text: "Twice a day" },
            {
              isCorrect: false,
              misconception: "Reads the dose as the count",
              reason: "No.",
              text: "Once",
            },
          ],
          question: "How often is it given?",
          visual: null,
        },
      ],
    }),
  );

  return { challenge, goal, skill, taught, user };
}

async function personalLayer({
  challenge,
  skill,
  taught,
}: Awaited<ReturnType<typeof nurseWithWrittenLessons>>) {
  const [versions, fieldItems] = await Promise.all([
    prisma.stepVariant.findMany({
      select: { key: true, kind: true, stepId: true },
      where: { stepId: { in: [taught.steps[0]?.id ?? "", challenge.steps[0]?.id ?? ""] } },
    }),
    prisma.item.count({ where: { field: "nursing", skillId: skill.id } }),
  ]);

  return { fieldItems, versions: versions.toSorted((a, b) => a.kind.localeCompare(b.kind)) };
}

describe(sessionPreparationWorkflow, () => {
  // A test running across midnight still reads the session it set up today.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts a content run for each unwritten lesson of today's session and the next study day, for the client that asked", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const today = getDateInTimeZone({ date: new Date(), timeZone: TIME_ZONE });

    const [plan, session, todayLesson, written, tomorrowLesson] = await Promise.all([
      planFixture({ goalId: goal.id }),
      studySessionFixture({ goalId: goal.id, localDate: today, userId: user.id }),
      libraryLessonFixture(),
      libraryLessonFixture({ contentStatus: "completed" }),
      libraryLessonFixture(),
    ]);

    await Promise.all([
      studySessionBlockFixture({ lessonId: todayLesson.id, position: 0, sessionId: session.id }),
      studySessionBlockFixture({ lessonId: written.id, position: 1, sessionId: session.id }),
      planItemFixture({
        lessonId: todayLesson.id,
        planId: plan.id,
        position: 0,
        scheduledFor: today,
      }),
      planItemFixture({
        lessonId: tomorrowLesson.id,
        planId: plan.id,
        position: 1,
        scheduledFor: new Date(today.getTime() + 86_400_000),
      }),
    ]);

    const result = await sessionPreparationWorkflow({
      goalId: goal.id,
      lessonsAskedAt: null,
      platform: "ios",
      userId: user.id,
    });

    expect(result).toStrictEqual({
      laterLessonIds: [tomorrowLesson.id],
      lessonIds: [todayLesson.id],
      status: "prepared",
    });

    const analytics = { distinctId: user.id, goalId: goal.id, platform: "ios" };

    expect(start).toHaveBeenCalledWith(lessonContentWorkflow, [
      {
        analytics,
        forExam: false,
        lessonId: todayLesson.id,
        planGoalId: goal.id,
        planManifest: expect.objectContaining({
          goalId: goal.id,
          targets: expect.arrayContaining([expect.objectContaining({ lessonId: todayLesson.id })]),
        }),
      },
    ]);

    expect(start).toHaveBeenCalledWith(lessonContentWorkflow, [
      {
        analytics,
        forExam: false,
        lessonId: tomorrowLesson.id,
        planGoalId: goal.id,
        planManifest: expect.objectContaining({
          goalId: goal.id,
          targets: expect.arrayContaining([
            expect.objectContaining({ lessonId: tomorrowLesson.id }),
          ]),
        }),
        wait: "later",
      },
    ]);

    expect(vi.mocked(createHook)).toHaveBeenCalledWith({ token: `session-prep:${user.id}` });
  });

  it("writes the learner's personal layer over today's written lessons", async () => {
    const nurse = await nurseWithWrittenLessons();
    const { challenge, goal, taught, user } = nurse;

    await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

    expect(generateStepVariant).toHaveBeenCalledWith(
      expect.objectContaining({ key: "no-install" }),
    );

    expect(generateChallengePlan).toHaveBeenCalledWith(
      expect.objectContaining({ field: "nursing", variant: "work" }),
    );

    expect(generateItems).toHaveBeenCalledWith(expect.objectContaining({ field: "nursing" }));

    await expect(personalLayer(nurse)).resolves.toStrictEqual({
      fieldItems: 1,
      versions: [
        { key: "nursing", kind: "field", stepId: challenge.steps[0]?.id },
        { key: "no-install", kind: "tool", stepId: taught.steps[0]?.id },
      ],
    });
  });

  it("writes the personal layer over the lessons it started once they are written", async () => {
    const nurse = await nurseWithWrittenLessons();
    const { goal, taught, user } = nurse;

    await prisma.lesson.update({
      data: { contentStatus: "pending" },
      where: { id: taught.lesson.id },
    });

    vi.mocked(sleep).mockImplementationOnce(async () => {
      await prisma.lesson.update({
        data: { contentStatus: "completed" },
        where: { id: taught.lesson.id },
      });
    });

    await expect(
      sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id }),
    ).resolves.toMatchObject({ lessonIds: [taught.lesson.id], status: "prepared" });

    await expect(personalLayer(nurse)).resolves.toMatchObject({
      versions: expect.arrayContaining([
        { key: "no-install", kind: "tool", stepId: taught.steps[0]?.id },
      ]),
    });
  });

  it("starts the lessons while another preparation is writing the learner's personal layer", async () => {
    const nurse = await nurseWithWrittenLessons();
    const { goal, taught, user } = nurse;

    await prisma.lesson.update({
      data: { contentStatus: "pending" },
      where: { id: taught.lesson.id },
    });

    vi.mocked(createHook).mockImplementation(
      (options) =>
        ({
          [Symbol.dispose]: vi.fn(),
          dispose: vi.fn(),
          getConflict: () =>
            Promise.resolve(
              options?.token?.startsWith("session-personal:")
                ? { returnValue: Promise.resolve(null), runId: "personalizing-prep" }
                : null,
            ),
          token: options?.token ?? "generated-token",
        }) as unknown as ReturnType<typeof createHook>,
    );

    await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

    expect(start).toHaveBeenCalledWith(lessonContentWorkflow, [
      expect.objectContaining({ lessonId: taught.lesson.id }),
    ]);

    expect(generateStepVariant).not.toHaveBeenCalled();
  });

  it("still writes the rest of the personal layer when one part of it fails", async () => {
    const nurse = await nurseWithWrittenLessons();
    const { challenge, goal, taught, user } = nurse;
    vi.mocked(generateItems).mockRejectedValue(new Error("Provider unavailable"));

    await expect(
      sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id }),
    ).resolves.toMatchObject({ status: "prepared" });

    await expect(personalLayer(nurse)).resolves.toStrictEqual({
      fieldItems: 0,
      versions: [
        { key: "nursing", kind: "field", stepId: challenge.steps[0]?.id },
        { key: "no-install", kind: "tool", stepId: taught.steps[0]?.id },
      ],
    });
  });

  it("outlines at the flex tier the first chapters of a skill due soon that no course teaches yet", async () => {
    const user = await userFixture();
    const today = getDateInTimeZone({ date: new Date(), timeZone: TIME_ZONE });

    const [goal, course, skill] = await Promise.all([
      goalFixture({ userId: user.id }),
      courseFixture({ outlineStatus: "completed" }),
      skillFixture(),
    ]);

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Base" }],
        skills: [
          {
            area: null,
            courseIds: [course.id],
            lessons: 4,
            name: skill.name,
            phase: 0,
            skillId: skill.id,
            weight: null,
          },
        ],
      },
    });

    const [later, lesson] = await Promise.all([skillFixture(), libraryLessonFixture()]);

    await Promise.all([
      planItemFixture({
        lessonId: lesson.id,
        planId: plan.id,
        position: 0,
        scheduledFor: new Date(today.getTime() + 86_400_000),
      }),
      planItemFixture({
        planId: plan.id,
        position: 1,
        scheduledFor: new Date(today.getTime() + 3 * 86_400_000),
        skillId: skill.id,
      }),
      planItemFixture({
        planId: plan.id,
        position: 2,
        scheduledFor: new Date(today.getTime() + 30 * 86_400_000),
        skillId: later.id,
      }),
    ]);

    await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({
        background: true,
        bands: [expect.objectContaining({ skills: [expect.objectContaining({ id: skill.id })] })],
        courseId: course.id,
      }),
    ]);

    expect(JSON.stringify(vi.mocked(start).mock.calls)).not.toContain(later.id);
  });

  it("outlines today's stand-in as the band the learner waits on", async () => {
    const user = await userFixture();
    const today = getDateInTimeZone({ date: new Date(), timeZone: TIME_ZONE });

    const [goal, course, skill] = await Promise.all([
      goalFixture({ userId: user.id }),
      courseFixture({ outlineStatus: "completed" }),
      skillFixture(),
    ]);

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Base" }],
        skills: [
          {
            area: null,
            courseIds: [course.id],
            lessons: 4,
            name: skill.name,
            phase: 0,
            skillId: skill.id,
            weight: null,
          },
        ],
      },
    });

    await planItemFixture({ planId: plan.id, position: 0, scheduledFor: today, skillId: skill.id });

    await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

    expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
      expect.objectContaining({ background: false, courseId: course.id, waitedSkillId: skill.id }),
    ]);
  });

  it.each([
    { background: true, days: 2, lessonDays: 1, when: "after tomorrow's lesson" },
    { background: false, days: 0, lessonDays: 0, when: "today" },
  ])(
    "outlines the next chapter of a language skill whose stand-in is due $when",
    async ({ background, days, lessonDays }) => {
      const user = await userFixture();
      const today = getDateInTimeZone({ date: new Date(), timeZone: TIME_ZONE });

      const [course, skill, chapter, lesson] = await Promise.all([
        courseFixture({ language: "pt", outlineStatus: "completed", targetLanguage: "en" }),
        skillFixture({ language: "pt", targetLanguage: "en" }),
        libraryChapterFixture({ language: "pt", targetLanguage: "en" }),
        libraryLessonFixture({ language: "pt", targetLanguage: "en" }),
      ]);

      const goal = await goalFixture({
        kind: "language",
        language: "pt",
        primaryCourseId: course.id,
        targetLanguage: "en",
        userId: user.id,
      });

      const plan = await planFixture({
        goalId: goal.id,
        graph: {
          phases: [{ milestone: null, name: "Trabalho" }],
          skills: [
            {
              area: null,
              courseIds: [course.id],
              lessons: 12,
              name: skill.name,
              phase: 0,
              skillId: skill.id,
              weight: null,
            },
          ],
        },
      });

      await Promise.all([
        courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
        prisma.chapterSkill.create({ data: { chapterId: chapter.id, skillId: skill.id } }),
        chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
        planItemFixture({
          lessonId: lesson.id,
          planId: plan.id,
          position: 0,
          scheduledFor: new Date(today.getTime() + lessonDays * 86_400_000),
          skillId: skill.id,
        }),
        planItemFixture({
          planId: plan.id,
          position: 1,
          scheduledFor: new Date(today.getTime() + days * 86_400_000),
          skillId: skill.id,
        }),
      ]);

      await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

      const ref = {
        area: null,
        description: skill.description,
        id: skill.id,
        key: skill.id,
        name: skill.name,
      };

      expect(start).toHaveBeenCalledWith(courseOutlineWorkflow, [
        {
          analytics: { distinctId: user.id, goalId: goal.id },
          background,
          ...(background ? {} : { waitedSkillId: skill.id }),
          bands: [
            {
              extend: [{ afterChapterId: chapter.id, lessons: 11, skill: ref }],
              level: "beginner",
              skills: [],
              withToolChapters: true,
            },
          ],
          courseId: course.id,
          forGuest: false,
          scope: {
            exams: [],
            // Named by the language it teaches, never the goal's title.
            generalGoal: "Inglês",
            language: course.language,
            ownerId: null,
            targetLanguage: course.targetLanguage,
          },
        },
      ]);
    },
  );

  it("starts the writing of a Plus learner's next checkpoint call ahead, so opening it never waits", async () => {
    const { checkpoints, goal, items, renting, user } = await languageGoalFixture();

    await Promise.all([
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
      prisma.planItem.updateMany({
        data: { status: "done" },
        where: {
          id: { in: [...items.slice(0, 2).map((item) => item.id), checkpoints[0]?.id ?? ""] },
        },
      }),
      prisma.languageSkillLevel.create({
        data: { language: "en", score: 2, skill: "speaking", startScore: 2, userId: user.id },
      }),
    ]);

    await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

    expect(start).toHaveBeenCalledWith(
      callContentWorkflow,
      [
        {
          kind: "unitScenario",
          level: "B1",
          targetRegion: "",
          unit: expect.objectContaining({ id: renting.id, title: renting.title }),
          userId: user.id,
        },
      ],
      { experimental_hook: { token: `scenario:${renting.id}:B1:` } },
    );

    expect(generateConversationScenario).not.toHaveBeenCalled();
  });

  it("writes a few questions for a topic the learner was taken to know that practice can't ask", async () => {
    const user = await userFixture();

    const [goal, nucleus] = await Promise.all([
      goalFixture({ userId: user.id }),
      skillFixture({ name: "Identificar as funções do núcleo" }),
    ]);

    const [session] = await Promise.all([
      studySessionFixture({ goalId: goal.id, userId: user.id }),
      planFixture({ goalId: goal.id }),
    ]);

    writePlacementQuestions();

    vi.mocked(requestClaimQuestionsFor).mockResolvedValueOnce({
      analytics: { distinctId: user.id, goalId: goal.id, platform: null },
      skillIds: [nucleus.id],
      status: "start",
    });

    await sessionPreparationWorkflow({ sessionId: session.id, userId: user.id });

    expect(generatePlacementItems).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        skills: [expect.objectContaining({ name: nucleus.name, quickCount: 0, tapCount: 3 })],
      }),
    );

    await expect(
      prisma.item.count({ where: { format: "order", skillId: nucleus.id } }),
    ).resolves.toBe(3);
  });

  it("writes the placement questions a subject the plan gained after placement lacks, in placement's first week only", async () => {
    const user = await userFixture();

    const [goal, reading, english] = await Promise.all([
      goalFixture({ userId: user.id }),
      skillFixture({ name: "Interpretar textos" }),
      skillFixture({ name: "Ler textos em inglês" }),
    ]);

    await Promise.all([
      planFixture({
        goalId: goal.id,
        graph: {
          phases: [{ milestone: null, name: "Fundamentos" }],
          skills: [
            graphSkill("Língua Portuguesa", reading.id),
            graphSkill("Língua Inglesa", english.id),
          ],
        },
      }),
      itemFixture({ skillId: reading.id }),
      ...["Ler", "Inferir", "Concluir"].map((step) =>
        itemFixture({
          content: {
            question: `Ordene a leitura. (${step})`,
            reason: "Cada etapa depende da anterior.",
            steps: ["Ler o título", "Ler o texto", step, "Responder"],
          },
          format: "order",
          skillId: reading.id,
        }),
      ),
    ]);

    writePlacementQuestions();

    await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

    expect(vi.mocked(generatePlacementItems).mock.calls).toStrictEqual([
      [
        expect.objectContaining({
          serviceTier: "flex",
          skills: [expect.objectContaining({ name: english.name, quickCount: 1, tapCount: 0 })],
        }),
      ],
      [
        expect.objectContaining({
          serviceTier: "flex",
          skills: [expect.objectContaining({ name: english.name, quickCount: 0, tapCount: 3 })],
        }),
      ],
    ]);

    await expect(prisma.item.count({ where: { skillId: english.id } })).resolves.toBe(4);

    vi.mocked(generatePlacementItems).mockClear();

    await Promise.all([
      prisma.goal.update({
        data: { createdAt: new Date(Date.now() - 8 * 86_400_000) },
        where: { id: goal.id },
      }),
      prisma.item.deleteMany({ where: { skillId: english.id } }),
    ]);

    await sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id });

    expect(generatePlacementItems).not.toHaveBeenCalled();
  });

  it("leaves the learner's lessons to a preparation that is already running", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    mockHookConflict({ returnValue: Promise.resolve(null), runId: "running-prep" });

    await expect(
      sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: user.id }),
    ).resolves.toStrictEqual({ status: "alreadyRunning" });

    expect(start).not.toHaveBeenCalled();
  });
});

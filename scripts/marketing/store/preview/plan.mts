/* oxlint-disable no-magic-numbers -- Sample learner, stage, and lesson data. */
import { type Sample, goalId, id } from "./lessons.mts";

function learner({ t, lang }: Sample) {
  const now = new Date().toISOString();
  const account = { email: "alex@zoonk.test", image: null, name: "Alex" };

  const baseGoal = {
    audience: null,
    company: null,
    contentCountry: null,
    countryDependent: false,
    displayName: t.goal,
    examCountry: null,
    examDate: null,
    examplesCountry: null,
    id: goalId,
    isActive: true,
    kind: "learn",
    language: lang,
    languageCountry: null,
    languageFlag: null,
    readingScript: null,
    rebuild: "none",
    regionChoices: [],
    scriptChoices: [],
    status: "active",
    suggested: [],
    targetLanguage: null,
    targetRegion: null,
    title: t.goal,
  };

  const summary = {
    account,
    activeGoalId: goalId,
    analytics: {
      disabled: true,
      goal: null,
      plan: "free",
      shareUsageData: null,
      usageDataSharing: null,
      username: "alex",
    },
    buddy: {
      beltColor: "yellow",
      energy: 64,
      glasses: "round",
      kind: "zu",
      name: "Zu",
      studiedToday: false,
    },
    goals: [
      { ...baseGoal, courseChapterId: null, courseId: null, courseLevel: null, isSettingUp: false },
    ],
    homeCountry: null,
    identity: {
      expiresAt: 4_102_444_800_000,
      isAnonymous: false,
      signedInAt: 1_767_225_600_000,
      userId: "7846d3f5-b9c4-4ded-b283-35f70a48af86",
    },
    level: { color: "yellow", level: 12 },
    missions: null,
    next: null,
    nextChangeAt: 4_102_444_800_000,
    places: {
      certificates: false,
      exam: true,
      lessons: false,
      mindMaps: true,
      mistakes: true,
      readyMistakes: 2,
      speaking: true,
    },
    readAt: Date.now(),
    tier: "free",
    timeZone: "America/New_York",
    waitingGoals: [],
  };

  const me = {
    account: {
      deletion: { hasAppleAccount: false },
      hasActiveSubscription: false,
      subscription: null,
    },
    user: {
      ...account,
      analyticsDisabled: true,
      createdAt: now,
      emailVerified: true,
      id: summary.identity.userId,
      updatedAt: now,
      username: "alex",
    },
  };

  return { baseGoal, me, now, summary };
}

function lessonStops({ t }: Sample) {
  return [t.scale, ...t.lessons].map((title, i) => {
    const lessonId = i === 0 ? id(1) : id(50 + i);

    return {
      answeredShare: 0,
      blockId: null,
      canSkip: true,
      characterName: null,
      closes: null,
      fullPaper: false,
      hold: null,
      key: `lesson:${lessonId}`,
      kind: "lesson",
      lessonId,
      minutes: null,
      number: null,
      planItemId: id(401 + i),
      practiceKey: null,
      questions: null,
      sessionId: null,
      stage: null,
      status: "todo",
      summary: null,
      title,
      wait: null,
    };
  });
}

export function planData(data: Sample) {
  const { t } = data;
  const { me, summary, baseGoal, now } = learner(data);

  const stage = {
    end: { kind: "trickster", planItemId: id(430), state: "todo", stopKey: "boss:1" },
    lessonsDone: 0,
    lessonsTotal: 6,
    number: 1,
  };

  const stops = lessonStops(data);

  const next = {
    block: { kind: "lessons", stops, subject: null, title: t.goal },
    datedMock: null,
    exam: null,
    following: null,
    mistakes: null,
    nextKey: stops[0]?.key,
    returning: null,
    review: null,
    stage,
    status: "study",
    writing: false,
  };

  const goal = {
    ...baseGoal,
    createdAt: now,
    details: {},
    examBlueprintId: null,
    plan: { lessonsDone: 0, lessonsKnown: 0, lessonsTotal: 6, ready: true },
    primaryCourseId: null,
    prompt: t.goal,
    timezone: "America/New_York",
  };

  const onboarding = {
    bookedExam: false,
    canTailor: false,
    contentCountry: { defaultCountry: null, picked: null, suggested: [] },
    dateProblem: null,
    decidesWhatFollows: [],
    examChoices: [],
    examDays: null,
    examSubjects: [],
    firstLesson: null,
    generationId: null,
    goal,
    goalIds: [goalId],
    guide: {
      aboutYouQuestions: 0,
      firstGoal: true,
      goalAnswers: [],
      lesson: { preparationMinutes: 1, state: "ready", title: t.scale },
      planQuestions: 0,
      questionsLater: false,
      steps: [
        { key: "goal", state: "done" },
        { key: "plan", state: "current" },
      ],
      testMinutes: null,
    },
    instrument: null,
    languageAim: null,
    placement: null,
    planReadiness: { readingNotice: false, ready: true },
    planRevealed: false,
    profile: { memoryEnabled: false, questions: [] },
    quickTestMinutes: 3,
    required: ["plan"],
    steps: ["plan"],
  };

  const plan = {
    access: { mocksRequirePlus: true },
    areas: [],
    bases: null,
    changes: [],
    course: null,
    examChoices: [],
    examDate: null,
    examDocument: "guide",
    focusTest: null,
    goalId,
    keepsStudying: false,
    languageAim: null,
    next: null,
    notice: null,
    numbers: { known: 0, studied: 0, total: 6 },
    ownLevel: null,
    pendingRedos: [],
    planId: id(500),
    ready: true,
    skipped: { lessons: 0, rows: [] },
    stages: [
      {
        ...stage,
        chapters: [
          {
            cells: ["next", "todo", "todo", "todo", "todo", "todo"],
            chapterId: id(400),
            closers: [],
            far: false,
            key: "algebra",
            lessonsDone: 0,
            lessonsTotal: 6,
            skillId: null,
            skills: [],
            state: "current",
            subject: null,
            title: t.scale,
            unitCall: null,
            writing: false,
          },
        ],
        state: "current",
      },
    ],
    state: null,
    steering: {
      difficultyBias: "standard",
      lessonsStudied: 0,
      mocks: { cadence: "usual", turns: [] },
      practice: { amount: "less", until: null },
      review: { off: false, until: null },
      skippedActivities: [],
    },
    writtenPractice: null,
  };

  return { me, next, onboarding, plan, summary };
}

import {
  type GradeTypedAnswerParams,
  type gradeTypedAnswer,
} from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { checkLikeTheKeys } from "@zoonk/ai/tasks/language/_test-utils/level-test-bank";
import { vi } from "vitest";
import { replyGrade } from "../lesson-player/_test-utils/reply-grade";
import { type getRequestProgressDateContext } from "../progress/get-request-date-context";

export const nextCache = {
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
  // Outside a request, Next.js' `io()` resolves at once, as it does here.
  io: async () => null,
  revalidateTag: vi.fn(),
};

// Tests run outside a request, where Next.js' `after` throws. Tests that check deferred work run it
// with `runDeferredWork` from `deferred-work.ts`.
export const nextServer = { after: vi.fn() };

export const nextHeaders = { cookies: vi.fn(async () => new Map()), headers: vi.fn() };

const getSession = vi.fn();
export const session = { getLearnerSession: getSession, getMemberSession: vi.fn(), getSession };

export const dateContext = { getRequestProgressDateContext: vi.fn() };

export const analytics = { trackServerEvent: vi.fn(), trackSystemEvent: vi.fn() };

async function gradeForReal(params: GradeTypedAnswerParams) {
  const actual = await vi.importActual<{ gradeTypedAnswer: typeof gradeTypedAnswer }>(
    "@zoonk/ai/tasks/grading/grade-typed-answer",
  );

  return actual.gradeTypedAnswer(params);
}

/** A file-local `vi.mock` requires its own worker; shared mocks belong here. */
export const boundaries = {
  "@sentry/nextjs": { captureMessage: vi.fn() },
  "@vercel/blob": {
    del: vi.fn(),
    get: vi.fn(),
    head: vi.fn(),
    issueSignedToken: vi.fn(),
    list: vi.fn(),
    presignUrl: vi.fn(),
    put: vi.fn(),
    setTtl: vi.fn(),
  },
  "@vercel/oidc": { getVercelOidcToken: vi.fn() },
  // A clip ends where its text does, unless a test says otherwise.
  "@zoonk/ai/tasks/audio/check-clip-ending": {
    checkClipEnding: vi.fn(async () => ({ data: { added: "none" as const, heard: "" } })),
  },
  "@zoonk/ai/tasks/audio/generate-language-audio": { generateLanguageAudio: vi.fn() },
  "@zoonk/ai/tasks/audio/voice-clip-with-model": { voiceClipWithModel: vi.fn() },
  "@zoonk/ai/tasks/audio/voice-listening-script": {
    joinListeningParts: vi.fn(),
    voiceListeningPart: vi.fn(),
  },
  "@zoonk/ai/tasks/brands/answer-brand-problem": { answerBrandProblem: vi.fn() },
  "@zoonk/ai/tasks/brands/brand-course-picture": { drawBrandCoursePicture: vi.fn() },
  "@zoonk/ai/tasks/brands/check-academy-lines": { checkAcademyLines: vi.fn() },
  "@zoonk/ai/tasks/brands/describe-course-pictures": { describeCoursePictures: vi.fn() },
  "@zoonk/ai/tasks/brands/describe-product": { describeProduct: vi.fn() },
  "@zoonk/ai/tasks/brands/find-changed-lessons": { findChangedLessons: vi.fn() },
  "@zoonk/ai/tasks/brands/organize-academy": { organizeAcademy: vi.fn() },
  "@zoonk/ai/tasks/brands/pick-company-pages": { pickCompanyPages: vi.fn() },
  "@zoonk/ai/tasks/brands/translate-academy": { translateAcademy: vi.fn() },
  "@zoonk/ai/tasks/brands/understand-brand-need": { understandBrandNeed: vi.fn() },
  "@zoonk/ai/tasks/brands/write-academy-lessons": { writeAcademyLessons: vi.fn() },
  "@zoonk/ai/tasks/brands/write-brand-academy": { writeBrandAcademy: vi.fn() },
  "@zoonk/ai/tasks/brands/write-brand-culture": { writeBrandCulture: vi.fn() },
  "@zoonk/ai/tasks/brands/write-first-stop-practice": { writeFirstStopPractice: vi.fn() },
  "@zoonk/ai/tasks/brands/write-opening-path": { writeOpeningPath: vi.fn() },
  "@zoonk/ai/tasks/brands/write-team-path": { writeTeamPath: vi.fn() },
  "@zoonk/ai/tasks/courses/course-details": { generateCourseDetails: vi.fn() },
  "@zoonk/ai/tasks/courses/course-icon": { generateCourseIcon: vi.fn() },
  "@zoonk/ai/tasks/curriculum/coverage-check": { checkCoverage: vi.fn() },
  "@zoonk/ai/tasks/curriculum/goal-connections": { writeGoalConnections: vi.fn() },
  // A goal that names no complete list, unless a test says otherwise.
  "@zoonk/ai/tasks/curriculum/member-coverage": {
    checkMemberCoverage: vi.fn(async () => ({
      data: { members: [], reason: null, set: null, uncovered: [] },
    })),
  },
  "@zoonk/ai/tasks/explain/quick-explanation": { generateQuickExplanation: vi.fn() },
  "@zoonk/ai/tasks/goals/find-exam-date": { findExamDate: vi.fn() },
  // Words that name no material, unless a test says otherwise.
  "@zoonk/ai/tasks/goals/own-material": {
    namesOwnMaterial: vi.fn(async () => ({ ownMaterial: false })),
  },
  "@zoonk/ai/tasks/goals/understand-goal": { understandGoal: vi.fn() },
  // What was heard is the line, unless a test says it was turned around.
  "@zoonk/ai/tasks/grading/changes-line": { changesLine: vi.fn(async () => false) },
  "@zoonk/ai/tasks/grading/explain-wrong-answer": { explainWrongAnswer: vi.fn() },
  "@zoonk/ai/tasks/grading/grade-essay": { gradeWritingEvidence: vi.fn() },
  // A line its lesson doesn't list is wrong, unless a test's judge says otherwise.
  "@zoonk/ai/tasks/grading/grade-reply": { gradeReply: vi.fn(async () => replyGrade(false)) },
  "@zoonk/ai/tasks/grading/grade-typed-answer": { gradeTypedAnswer: vi.fn(gradeForReal) },
  "@zoonk/ai/tasks/grading/sketch-feedback": { inspectSketch: vi.fn() },
  "@zoonk/ai/tasks/grading/writing-feedback": { giveWritingFeedback: vi.fn() },
  "@zoonk/ai/tasks/hints/activity-hint": { activityHint: vi.fn() },
  "@zoonk/ai/tasks/icons/icon-match": { matchLessonIcons: vi.fn() },
  "@zoonk/ai/tasks/icons/lesson-icon-image": { generateLessonIconImage: vi.fn() },
  "@zoonk/ai/tasks/identity/library-identity-decision": { decideLibraryIdentity: vi.fn() },
  "@zoonk/ai/tasks/identity/library-search-terms": { generateSearchTerms: vi.fn() },
  "@zoonk/ai/tasks/identity/unsafe-prompt": { classifyUnsafePrompt: vi.fn() },
  "@zoonk/ai/tasks/images/image-check": { checkLessonImage: vi.fn() },
  "@zoonk/ai/tasks/images/image-scene": { generateImageScene: vi.fn() },
  "@zoonk/ai/tasks/images/lesson-diagram": { generateLessonDiagram: vi.fn() },
  "@zoonk/ai/tasks/images/lesson-image": { generateLessonImage: vi.fn() },
  "@zoonk/ai/tasks/images/lesson-map": { generateLessonMap: vi.fn() },
  "@zoonk/ai/tasks/images/lesson-map-check": { checkLessonMap: vi.fn() },
  "@zoonk/ai/tasks/items/work-field": { classifyWorkField: vi.fn() },
  "@zoonk/ai/tasks/items/write-writing-prompt": { writeWritingPrompt: vi.fn() },
  "@zoonk/ai/tasks/language/alphabet-lesson": {
    fixAlphabetLesson: vi.fn(),
    generateAlphabetLesson: vi.fn(),
  },
  "@zoonk/ai/tasks/language/assess-pronunciation": { assessPronunciation: vi.fn() },
  "@zoonk/ai/tasks/language/call-goodbye": { checkCallGoodbye: vi.fn() },
  "@zoonk/ai/tasks/language/check-level-test-questions": {
    checkLevelTestQuestions: vi.fn(checkLikeTheKeys),
  },
  "@zoonk/ai/tasks/language/check-sentence-orders": { checkSentenceOrders: vi.fn() },
  "@zoonk/ai/tasks/language/conversation-feedback": { writeConversationFeedback: vi.fn() },
  "@zoonk/ai/tasks/language/conversation-scenario": { generateConversationScenario: vi.fn() },
  "@zoonk/ai/tasks/language/exam-speaking-card": { generateExamSpeakingCard: vi.fn() },
  "@zoonk/ai/tasks/language/exam-speaking-photo": { drawExamSpeakingPhoto: vi.fn() },
  "@zoonk/ai/tasks/language/explain-spoken-answer": { explainSpokenAnswer: vi.fn() },
  "@zoonk/ai/tasks/language/language-lesson": {
    generateLanguageLesson: vi.fn(),
    generateLanguageLessonActivities: vi.fn(),
  },
  "@zoonk/ai/tasks/language/language-lesson-check": { checkLanguageLesson: vi.fn() },
  "@zoonk/ai/tasks/language/level-test-bank": { generateLevelTestBankPart: vi.fn() },
  "@zoonk/ai/tasks/language/mistake-pattern": { findMistakePattern: vi.fn() },
  "@zoonk/ai/tasks/language/romanize-speech": { romanizeSpeech: vi.fn() },
  "@zoonk/ai/tasks/language/speaking-mock-scenario": { generateSpeakingMockScenario: vi.fn() },
  "@zoonk/ai/tasks/language/speaking-score": { scoreSpeaking: vi.fn() },
  "@zoonk/ai/tasks/language/transcribe-speech": { transcribeSpeech: vi.fn() },
  "@zoonk/ai/tasks/lesson-marks/lesson-marks": { tagLesson: vi.fn() },
  "@zoonk/ai/tasks/lesson-writer/lesson-fix": { fixLessonDraft: vi.fn() },
  "@zoonk/ai/tasks/lesson-writer/lesson-writer": { writeLessonDraft: vi.fn() },
  "@zoonk/ai/tasks/listening/write-listening-set": { writeListeningSet: vi.fn() },
  "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session": {
    closeGeminiLiveSession: vi.fn(),
    connectGeminiLiveSession: vi.fn(),
    createGeminiLiveSession: vi.fn(),
    isGeminiLiveAvailable: vi.fn(),
  },
  "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session": {
    createGptLiveSession: vi.fn(),
    hangUpGptLiveSession: vi.fn(),
    isGptLiveAvailable: vi.fn(),
    isGptLiveSessionOn: vi.fn(),
    recordGptLiveUsage: vi.fn(),
  },
  "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-sideband": { listenToGptLiveSession: vi.fn() },
  "@zoonk/ai/tasks/material/answer-from-material": { answerFromMaterial: vi.fn() },
  "@zoonk/ai/tasks/material/cite-material": { citeMaterial: vi.fn() },
  "@zoonk/ai/tasks/memory/memory-extraction": { extractMemoryFacts: vi.fn() },
  "@zoonk/ai/tasks/memory/memory-gate": { gateMemoryFact: vi.fn() },
  "@zoonk/ai/tasks/memory/memory-reconcile": { reconcileMemoryFact: vi.fn() },
  "@zoonk/ai/tasks/memory/memory-relevance": { selectRelevantMemoryFacts: vi.fn() },
  "@zoonk/ai/tasks/mind-maps/mind-map-check": { checkMindMapImage: vi.fn() },
  "@zoonk/ai/tasks/mind-maps/mind-map-image": { generateMindMapImage: vi.fn() },
  "@zoonk/ai/tasks/mind-maps/mind-map-request": { readMindMapRequest: vi.fn() },
  "@zoonk/ai/tasks/mind-maps/mind-map-structure": { generateMindMapStructure: vi.fn() },
  "@zoonk/ai/tasks/mistakes/mistake-cause": { classifyMistakeCause: vi.fn() },
  // Words and pictures that may be on a public page, unless a test says otherwise.
  "@zoonk/ai/tasks/people/check-page-picture": {
    checkPagePicture: vi.fn(async () => ({ refused: false })),
  },
  "@zoonk/ai/tasks/people/check-page-words": {
    checkPageWordRows: vi.fn(async ({ rows }: { rows: readonly string[] }) => ({
      refused: rows.map(() => false),
    })),
  },
  "@zoonk/ai/tasks/people/read-cv": { readCv: vi.fn() },
  "@zoonk/ai/tasks/plans/plan-edit-intent": { interpretPlanEdit: vi.fn() },
  "@zoonk/ai/tasks/plans/topic-skill-names": { nameTopicSkills: vi.fn() },
  "@zoonk/ai/tasks/profile/background-placement": { judgeBackgroundPlacement: vi.fn() },
  "@zoonk/ai/tasks/profile/practitioner-audience": { judgePractitionerAudience: vi.fn() },
  "@zoonk/ai/tasks/quality/lesson-quality-check": { checkLessonQuality: vi.fn() },
  "@zoonk/ai/tasks/research/exam-identity-decision": { decideExamIdentity: vi.fn() },
  "@zoonk/ai/tasks/teams/ask-about-course": { askAboutCourse: vi.fn() },
  "@zoonk/ai/tasks/teams/place-document-points": { placeDocumentPoints: vi.fn() },
  "@zoonk/ai/tasks/teams/read-certificate-photo": { readCertificatePhoto: vi.fn() },
  "@zoonk/ai/tasks/teams/read-document-points": { readDocumentPoints: vi.fn() },
  "@zoonk/ai/tasks/teams/sort-team-need": { sortTeamNeed: vi.fn() },
  "@zoonk/ai/tasks/teams/translate-company-words": { translateCompanyWords: vi.fn() },
  "@zoonk/ai/tasks/teams/translate-course-outline": { translateCourseOutline: vi.fn() },
  "@zoonk/ai/tasks/variants/example-lines": { generateExampleLines: vi.fn() },
  "@zoonk/mailer": { sendEmail: vi.fn() },
  "@zoonk/utils/logger": { logInfo: vi.fn(), logWarning: vi.fn() },
  "posthog-node": { PostHog: vi.fn() },
  undici: { fetch: vi.fn() },
};

export async function resetBoundaries(): Promise<void> {
  const actualDateContext = await vi.importActual<{
    getRequestProgressDateContext: typeof getRequestProgressDateContext;
  }>("../progress/get-request-date-context");

  [
    ...Object.values(nextCache),
    ...Object.values(nextServer),
    nextHeaders.cookies,
    nextHeaders.headers,
    session.getSession,
    dateContext.getRequestProgressDateContext,
    analytics.trackServerEvent,
    analytics.trackSystemEvent,
    ...Object.values(boundaries).flatMap((mocks) => Object.values(mocks)),
  ].forEach((fn) => {
    if (vi.isMockFunction(fn)) {
      fn.mockReset();
    }
  });

  const liveCall = boundaries["@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session"];
  liveCall.isGeminiLiveAvailable.mockReturnValue(true);

  liveCall.closeGeminiLiveSession.mockResolvedValue("ended");
  liveCall.connectGeminiLiveSession.mockResolvedValue("test-answer");
  liveCall.createGeminiLiveSession.mockImplementation(async () => `session-${crypto.randomUUID()}`);

  const gptLive = boundaries["@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session"];
  gptLive.isGptLiveAvailable.mockReturnValue(true);

  gptLive.createGptLiveSession.mockImplementation(async () => ({
    sdp: "test-answer",
    sessionId: `gpt-${crypto.randomUUID()}`,
  }));

  session.getSession.mockResolvedValue(null);

  nextHeaders.cookies.mockImplementation(async () => new Map());
  nextHeaders.headers.mockImplementation(async () => new Headers());

  dateContext.getRequestProgressDateContext.mockImplementation(
    actualDateContext.getRequestProgressDateContext,
  );
}

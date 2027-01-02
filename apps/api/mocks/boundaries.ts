import { checkLikeTheKeys } from "@zoonk/ai/tasks/language/_test-utils/level-test-bank";
import { type extractExamBlueprint as ExtractExamBlueprint } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { vi } from "vitest";
import { solveLikeTheKeys } from "../src/workflows/_test-utils/solved-items";

export const nextServer = { after: vi.fn() };

/**
 * Test files share workers, so these are mocked once per worker and reset for each file. A new
 * model call a test reaches goes here: a file's own `vi.mock` gives it a worker of its own.
 */
const extractExamBlueprint = vi.fn<typeof ExtractExamBlueprint>();

/** A mocked reading lists each subject's topics, which its own read then copies back. */
async function readMockedSubjectTopics({ subject }: { subject: number }) {
  const [last] = extractExamBlueprint.mock.results.slice(-1);
  const reading = last?.type === "return" ? await last.value : undefined;
  const read = reading?.data.subjects[subject];

  return {
    data: {
      matrix: read?.matrix ?? [],
      topicHeadings: read?.topicHeadings ?? [],
      topics: read?.topics ?? [],
    },
  };
}

export const boundaries = {
  "@vercel/blob": {
    del: vi.fn(),
    get: vi.fn(),
    head: vi.fn(),
    list: vi.fn(() => Promise.resolve({ blobs: [], hasMore: false })),
    put: vi.fn(),
  },
  // A clip ends where its text does, unless a test says otherwise.
  "@zoonk/ai/tasks/audio/check-clip-ending": {
    checkClipEnding: vi.fn(async () => ({ data: { added: "none" as const, heard: "" } })),
  },
  "@zoonk/ai/tasks/audio/generate-language-audio": { generateLanguageAudio: vi.fn() },
  "@zoonk/ai/tasks/audio/voice-clip-with-model": { voiceClipWithModel: vi.fn() },
  "@zoonk/ai/tasks/courses/course-details": { generateCourseDetails: vi.fn() },
  "@zoonk/ai/tasks/courses/course-icon": { generateCourseIcon: vi.fn() },
  "@zoonk/ai/tasks/curriculum/course-outline": {
    generateCourseOutline: vi.fn(),
    streamCourseOutline: vi.fn(),
  },
  "@zoonk/ai/tasks/curriculum/coverage-check": { checkCoverage: vi.fn() },
  "@zoonk/ai/tasks/curriculum/goal-connections": { writeGoalConnections: vi.fn() },
  "@zoonk/ai/tasks/curriculum/goal-opening": { generateGoalOpening: vi.fn() },
  // A goal that names no complete list, unless a test says otherwise.
  "@zoonk/ai/tasks/curriculum/member-coverage": {
    checkMemberCoverage: vi.fn(async () => ({
      data: { members: [], reason: null, set: null, uncovered: [] },
    })),
  },
  "@zoonk/ai/tasks/curriculum/skill-graph-calls": {
    generateSkillGraphFrame: vi.fn(),
    generateSkillGraphSection: vi.fn(),
    generateWholeSkillGraph: vi.fn(),
  },
  "@zoonk/ai/tasks/curriculum/skill-lesson-order": { orderSkillLessons: vi.fn() },
  "@zoonk/ai/tasks/curriculum/teaching-chapters": { findTeachingChapters: vi.fn() },
  "@zoonk/ai/tasks/drawn-lesson/lesson-brief": { briefLesson: vi.fn() },
  "@zoonk/ai/tasks/explain/question-generality": { classifyQuestionGenerality: vi.fn() },
  "@zoonk/ai/tasks/explain/quick-explanation": { generateQuickExplanation: vi.fn() },
  "@zoonk/ai/tasks/goals/find-exam-date": { findExamDate: vi.fn() },
  // Words that name no material, unless a test says otherwise.
  "@zoonk/ai/tasks/goals/own-material": {
    namesOwnMaterial: vi.fn(async () => ({ ownMaterial: false })),
  },
  "@zoonk/ai/tasks/goals/understand-goal": { understandGoal: vi.fn() },
  "@zoonk/ai/tasks/icons/icon-match": { matchLessonIcons: vi.fn() },
  "@zoonk/ai/tasks/icons/lesson-icon-image": { generateLessonIconImage: vi.fn() },
  "@zoonk/ai/tasks/identity/goal-specificity": { classifyGoalSpecificity: vi.fn() },
  "@zoonk/ai/tasks/identity/library-identity-decision": { decideLibraryIdentity: vi.fn() },
  "@zoonk/ai/tasks/identity/library-search-terms": { generateSearchTerms: vi.fn() },
  "@zoonk/ai/tasks/identity/unsafe-prompt": { classifyUnsafePrompt: vi.fn() },
  "@zoonk/ai/tasks/images/image-check": { checkLessonImage: vi.fn() },
  "@zoonk/ai/tasks/images/image-scene": { generateImageScene: vi.fn() },
  "@zoonk/ai/tasks/images/lesson-diagram": { generateLessonDiagram: vi.fn() },
  "@zoonk/ai/tasks/images/lesson-image": { generateLessonImage: vi.fn() },
  "@zoonk/ai/tasks/images/lesson-map": { generateLessonMap: vi.fn() },
  "@zoonk/ai/tasks/images/lesson-map-check": { checkLessonMap: vi.fn() },
  "@zoonk/ai/tasks/items/check-recall-overlap": { checkRecallOverlap: vi.fn() },
  "@zoonk/ai/tasks/items/generate-items": { generateItems: vi.fn() },
  "@zoonk/ai/tasks/items/past-questions": { extractPastQuestions: vi.fn() },
  "@zoonk/ai/tasks/items/placement-items": { generatePlacementItems: vi.fn() },
  "@zoonk/ai/tasks/items/solve-items": { solveItems: vi.fn(solveLikeTheKeys) },
  "@zoonk/ai/tasks/items/statute-drills": { generateStatuteDrills: vi.fn() },
  "@zoonk/ai/tasks/items/work-field": { classifyWorkField: vi.fn() },
  "@zoonk/ai/tasks/items/write-item-set": { writeItemSet: vi.fn() },
  "@zoonk/ai/tasks/language/alphabet-lesson": {
    fixAlphabetLesson: vi.fn(),
    generateAlphabetLesson: vi.fn(),
  },
  "@zoonk/ai/tasks/language/check-level-test-questions": {
    checkLevelTestQuestions: vi.fn(checkLikeTheKeys),
  },
  "@zoonk/ai/tasks/language/check-sentence-orders": { checkSentenceOrders: vi.fn() },
  "@zoonk/ai/tasks/language/conversation-scenario": { generateConversationScenario: vi.fn() },
  "@zoonk/ai/tasks/language/language-lesson": {
    fixLanguageLesson: vi.fn(),
    generateLanguageLesson: vi.fn(),
  },
  "@zoonk/ai/tasks/language/language-lesson-check": { checkLanguageLesson: vi.fn() },
  "@zoonk/ai/tasks/language/language-sentence-orders": { generateLanguageSentenceOrders: vi.fn() },
  "@zoonk/ai/tasks/language/level-test-bank": { generateLevelTestBankPart: vi.fn() },
  "@zoonk/ai/tasks/language/skill-levels": { classifySkillLevels: vi.fn() },
  // Most lessons teach no law: one that does mocks the laws it names.
  "@zoonk/ai/tasks/lesson-laws/lesson-laws": {
    generateLessonLaws: vi.fn(() => Promise.resolve({ data: { guidelines: [], laws: [] } })),
  },
  "@zoonk/ai/tasks/lesson-laws/pick-law-articles": { pickLawArticles: vi.fn() },
  "@zoonk/ai/tasks/lesson-marks/lesson-marks": { tagLesson: vi.fn() },
  "@zoonk/ai/tasks/lesson-spec/lesson-spec": { generateLessonSpec: vi.fn() },
  "@zoonk/ai/tasks/lesson-spec/picture-need": { judgePicture: vi.fn() },
  "@zoonk/ai/tasks/lesson-writer/lesson-fix": { fixLessonDraft: vi.fn() },
  "@zoonk/ai/tasks/lesson-writer/lesson-writer": { writeLessonDraft: vi.fn() },
  "@zoonk/ai/tasks/lessons/lesson-covers": { generateLessonCovers: vi.fn() },
  "@zoonk/ai/tasks/lessons/lesson-question": { streamLessonQuestionAnswer: vi.fn() },
  "@zoonk/ai/tasks/listening/write-listening-set": { writeListeningSet: vi.fn() },
  "@zoonk/ai/tasks/material/transcribe-material": { transcribeMaterial: vi.fn() },
  "@zoonk/ai/tasks/mind-maps/mind-map-check": { checkMindMapImage: vi.fn() },
  "@zoonk/ai/tasks/mind-maps/mind-map-image": { generateMindMapImage: vi.fn() },
  "@zoonk/ai/tasks/mind-maps/mind-map-request": { readMindMapRequest: vi.fn() },
  "@zoonk/ai/tasks/mind-maps/mind-map-structure": { generateMindMapStructure: vi.fn() },
  // A topic skill keeps its syllabus line's name, unless a test says otherwise.
  "@zoonk/ai/tasks/plans/topic-skill-names": {
    nameTopicSkills: vi.fn(
      async ({ topics }: { topics: readonly { description: string; name: string }[] }) => ({
        data: topics.map(({ description, name }) => ({ description, name })),
      }),
    ),
  },
  "@zoonk/ai/tasks/products/compare-release-lessons": { compareReleaseLessons: vi.fn() },
  "@zoonk/ai/tasks/profile/background-placement": { judgeBackgroundPlacement: vi.fn() },
  "@zoonk/ai/tasks/profile/practitioner-audience": { judgePractitionerAudience: vi.fn() },
  "@zoonk/ai/tasks/profile/suggest-profile-tools": { suggestProfileTools: vi.fn() },
  "@zoonk/ai/tasks/quality/lesson-quality-check": { checkLessonQuality: vi.fn() },
  "@zoonk/ai/tasks/research/brand-page-kind": { judgeBrandPage: vi.fn() },
  "@zoonk/ai/tasks/research/changing-facts": { detectChangingFacts: vi.fn() },
  "@zoonk/ai/tasks/research/check-cited-facts": { checkCitedFacts: vi.fn() },
  "@zoonk/ai/tasks/research/check-exam-reading": { checkExamReading: vi.fn() },
  "@zoonk/ai/tasks/research/exam-identity-decision": { decideExamIdentity: vi.fn() },
  "@zoonk/ai/tasks/research/extract-exam-blueprint": { extractExamBlueprint },
  "@zoonk/ai/tasks/research/extract-question-formats": { extractQuestionFormats: vi.fn() },
  "@zoonk/ai/tasks/research/find-board-topic-frequency": { findBoardTopicFrequency: vi.fn() },
  "@zoonk/ai/tasks/research/find-choice-options": { findChoiceOptions: vi.fn() },
  "@zoonk/ai/tasks/research/find-course-weights": { findCourseWeights: vi.fn() },
  "@zoonk/ai/tasks/research/find-domain-shares": { findDomainShares: vi.fn() },
  "@zoonk/ai/tasks/research/find-exam-pay": { findExamPay: vi.fn(async () => ({ data: [] })) },
  // A notice has the role it's read for, unless a test says otherwise.
  "@zoonk/ai/tasks/research/find-exam-roles": {
    findExamRoles: vi.fn(async ({ role }: { role: string | null }) => ({
      data: { asked: role ? [role] : [], roles: role ? [role] : [] },
    })),
  },
  // Every document found is the exam's, unless a test says otherwise.
  "@zoonk/ai/tasks/research/find-notice-documents": {
    findNoticeDocuments: vi.fn(async () => ({ data: { notice: 1, others: [] } })),
  },
  "@zoonk/ai/tasks/research/find-official-sources": { findOfficialSources: vi.fn() },
  "@zoonk/ai/tasks/research/find-part-numbers": { findPartNumbers: vi.fn() },
  "@zoonk/ai/tasks/research/find-product-pages": { findProductPages: vi.fn() },
  "@zoonk/ai/tasks/research/find-subject-questions": { findSubjectQuestions: vi.fn() },
  "@zoonk/ai/tasks/research/find-target-cutoff": { findTargetCutoff: vi.fn() },
  "@zoonk/ai/tasks/research/find-topic-frequency": { findTopicFrequency: vi.fn() },
  "@zoonk/ai/tasks/research/find-written-task-subjects": { findWrittenTaskSubjects: vi.fn() },
  "@zoonk/ai/tasks/research/read-product-pages": { readProductPages: vi.fn() },
  "@zoonk/ai/tasks/research/read-subject-topics": {
    readSubjectTopics: vi.fn(readMockedSubjectTopics),
  },
  "@zoonk/ai/tasks/research/read-written-grading": { readWrittenGrading: vi.fn() },
  "@zoonk/ai/tasks/research/research-plan": { generateExamResearchPlan: vi.fn() },
  "@zoonk/ai/tasks/research/source-change-notice": { generateSourceChangeNotice: vi.fn() },
  "@zoonk/ai/tasks/research/source-research-plan": { generateSourceResearchPlan: vi.fn() },
  "@zoonk/ai/tasks/research/translate-exam-words": {
    translateExamWords: vi.fn(async ({ lines }: { lines: readonly { text: string }[] }) => ({
      data: { words: Object.fromEntries(lines.map(({ text }) => [text, `Translated ${text}`])) },
    })),
  },
  "@zoonk/ai/tasks/research/upload-visibility": { classifyUploadVisibility: vi.fn() },
  "@zoonk/ai/tasks/schools/judge-taught-parts": { judgeTaughtParts: vi.fn() },
  "@zoonk/ai/tasks/tool-lesson/read-tool-lesson": { readToolLesson: vi.fn() },
  // A repair changes nothing, unless a test says otherwise.
  "@zoonk/ai/tasks/tool-lesson/write-tool-lesson": {
    repairToolLesson: vi.fn(async () => ({ changes: [] })),
    writeToolLesson: vi.fn(),
  },
  "@zoonk/ai/tasks/tutor/goal-tutor": { streamGoalTutorAnswer: vi.fn() },
  "@zoonk/ai/tasks/variants/example-lines": { generateExampleLines: vi.fn() },
  "@zoonk/core/analytics/server": { trackServerEvent: vi.fn(), trackSystemEvent: vi.fn() },
  "@zoonk/core/images/upload-image": { uploadImage: vi.fn() },
  ai: { generateSpeech: vi.fn() },
  "next/headers": {
    cookies: vi.fn(async () => new Map()),
    headers: vi.fn(async () => new Headers()),
  },
  undici: { fetch: vi.fn() },
};

export function resetBoundaries(): void {
  [
    ...Object.values(nextServer),
    ...Object.values(boundaries).flatMap((mocks) => Object.values(mocks)),
  ].forEach((mock) => {
    mock.mockReset();
  });
}

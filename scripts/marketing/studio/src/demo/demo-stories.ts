import "server-only";
import { type DemoUnderstoodStory, getUnderstoodStory } from "@/components/demo/demo-study-story";
import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { type MindMapsPage } from "@zoonk/learn/mind-maps/_utils/mind-maps-page";
import { type StageRow } from "@zoonk/learn/stages/stage-rows";
import { getCallStory, getSpeakingTaskStory } from "./demo-call-story";
import { getCertificateStory } from "./demo-certificate-story";
import { getDialogueLesson } from "./demo-dialogue-story";
import { getAverageLesson, getWavesLesson } from "./demo-drawn-lessons";
import { type DemoDuelStory, getDuelStory } from "./demo-duel-story";
import { type DemoLessonStory, getAverageQuestion, getExamLesson } from "./demo-exam-lesson";
import { getGuitarHoldLesson, getGuitarLesson } from "./demo-guitar-story";
import { getSketchLesson, getSpeechLesson, getStoryLesson } from "./demo-hands-on";
import { getDiscountLesson } from "./demo-lesson-practice";
import { getCustomersLesson, getLightLesson, getSqlLesson } from "./demo-lesson-stories";
import { getMindMapsStory } from "./demo-mind-maps-story";
import { type DemoMockStory, getMockStory } from "./demo-mock";
import { getCallPlan, getCostsPlan, getExamPlan, getMaterialPlan } from "./demo-other-plans";
import { getPercentScreens, getReviewLesson } from "./demo-percent-story";
import { getPathStages } from "./demo-plan-path-story";
import { getSolutionPlan, toLearn } from "./demo-plan-story";
import {
  type DemoLevelStory,
  type DemoReviewStory,
  type DemoTestOutStory,
  getLevelStory,
  getMockReviewStory,
  getTestOutStory,
} from "./demo-practice-story";
import { type DemoNotebookStory, getNotebookStory, getReminderStory } from "./demo-study-story";
import {
  type DemoAboutYou,
  type DemoLessonTutor,
  type DemoTutorStory,
  getLessonTutor,
  getMemoryStory,
  getTutorStory,
} from "./demo-tutor-story";
import { getWordOfMouthLesson } from "./demo-word-of-mouth";
import {
  type DemoCriterionCard,
  type DemoWritingStory,
  getWritingStory,
} from "./demo-writing-story";
import { getTargetLanguageCard } from "./demo-writing-target-story";
import { getCookieLesson } from "./school-lesson-story";
import { type DemoScreen } from "./screens";

export type DemoStory =
  | { kind: "call"; call: LanguageConversationView }
  | { kind: "certificate"; facts: CertificateFacts }
  | { kind: "criterion"; card: DemoCriterionCard }
  | { kind: "duel"; duel: DemoDuelStory }
  | {
      kind: "lesson";
      answered: boolean | "selected";
      lesson: DemoLessonStory;
      tutor: DemoLessonTutor;
    }
  | { kind: "level"; level: DemoLevelStory }
  | { kind: "mockReview"; review: DemoReviewStory }
  | { aboutYou: DemoAboutYou; kind: "memory" }
  | { kind: "mindMaps"; mindMaps: MindMapsPage }
  | { kind: "mock"; mock: DemoMockStory }
  | { kind: "notebook"; notebook: DemoNotebookStory }
  | { kind: "plan"; learn: GoalLearnView }
  | { kind: "planPath"; stages: StageRow[] }
  | { kind: "reminders"; reminder: StudyReminderView }
  | { kind: "testOut"; testOut: DemoTestOutStory }
  | { kind: "tutor"; tutor: DemoTutorStory }
  | { kind: "understood"; understood: DemoUnderstoodStory }
  | { kind: "writing"; writing: DemoWritingStory }
  | { kind: "writingCriterion"; grade: WritingResult };

async function getMaterialPlanStory(): Promise<DemoStory> {
  const { goal, understood } = await getUnderstoodStory("biology");
  const plan = await getMaterialPlan(goal, understood.draft.title);
  return { kind: "plan", learn: toLearn(plan) };
}

async function lessonStory(
  lesson: DemoLessonStory,
  { answered = false }: { answered?: boolean | "selected" } = {},
): Promise<DemoStory> {
  return { answered, kind: "lesson", lesson, tutor: await getLessonTutor(lesson.tutor) };
}

async function getPercentLesson(screen: "chart" | "worked"): Promise<DemoLessonStory> {
  const [screens, { title, tutor }] = await Promise.all([getPercentScreens(), getExamLesson()]);
  return { presses: screen === "worked" ? 2 : undefined, steps: [screens[screen]], title, tutor };
}

/** Criteria of the example essay's result, as the result lists them: level, comment, passage and example. */
async function getCriterionStory(ids: readonly string[]): Promise<DemoStory> {
  const { grade } = await getWritingStory();
  const criteria = grade.criteria.filter((item) => ids.includes(item.id));

  if (criteria.length !== ids.length) {
    throw new Error(`No example criteria ${ids.join(", ")}`);
  }

  return { grade: { ...grade, criteria }, kind: "writingCriterion" };
}

const STORIES: Readonly<Record<DemoScreen, () => Promise<DemoStory>>> = {
  call: async () => ({ call: await getCallStory({ completed: false }), kind: "call" }),
  "call-feedback": async () => ({ call: await getCallStory({ completed: true }), kind: "call" }),
  "call-speaking-task": async () => ({ call: await getSpeakingTaskStory(), kind: "call" }),
  "certificate-course": async () => ({
    facts: await getCertificateStory("sql"),
    kind: "certificate",
  }),
  "certificate-language": async () => ({
    facts: await getCertificateStory("languageLevel"),
    kind: "certificate",
  }),
  "certificate-physics": async () => ({
    facts: await getCertificateStory("physics"),
    kind: "certificate",
  }),
  duel: async () => ({ duel: await getDuelStory({ won: false }), kind: "duel" }),
  "duel-won": async () => ({ duel: await getDuelStory({ won: true }), kind: "duel" }),
  "exam-question": async () => lessonStory(await getExamLesson()),
  "lesson-average": async () => lessonStory(await getAverageLesson("watch")),
  "lesson-average-question": async () =>
    lessonStory(await getAverageQuestion(), { answered: true }),
  "lesson-average-try": async () => lessonStory(await getAverageLesson("try")),
  "lesson-chart": async () => lessonStory(await getPercentLesson("chart")),
  "lesson-customers": async () => lessonStory(await getCustomersLesson()),
  "lesson-dialogue": async () => lessonStory(await getDialogueLesson()),
  "lesson-guitar": async () => lessonStory(await getGuitarLesson()),
  "lesson-guitar-hold": async () => lessonStory(await getGuitarHoldLesson()),
  "lesson-light": async () => lessonStory(await getLightLesson()),
  "lesson-sketch": async () => lessonStory(await getSketchLesson()),
  "lesson-speech": async () => lessonStory(await getSpeechLesson()),
  "lesson-sql": async () => lessonStory(await getSqlLesson()),
  "lesson-story": async () => lessonStory(await getStoryLesson()),
  "lesson-try": async () => lessonStory(await getDiscountLesson()),
  "lesson-waves": async () => lessonStory(await getWavesLesson()),
  "lesson-word-of-mouth": async () => lessonStory(await getWordOfMouthLesson()),
  "lesson-worked": async () => lessonStory(await getPercentLesson("worked")),
  "level-result": async () => ({ kind: "level", level: await getLevelStory() }),
  "mind-maps-page": async () => ({ kind: "mindMaps", mindMaps: await getMindMapsStory() }),
  mistake: async () => lessonStory(await getExamLesson(), { answered: true }),
  "mock-result": async () => ({ kind: "mock", mock: await getMockStory() }),
  "mock-review": async () => ({ kind: "mockReview", review: await getMockReviewStory() }),
  notebook: async () => ({ kind: "notebook", notebook: await getNotebookStory() }),
  "plan-call": async () => ({ kind: "plan", learn: toLearn(await getCallPlan(), { end: "call" }) }),
  "plan-career-change": async () => ({
    kind: "plan",
    learn: toLearn(await getSolutionPlan("career-change")),
  }),
  "plan-costs": async () => ({ kind: "plan", learn: toLearn(await getCostsPlan()) }),
  "plan-essay": async () => ({
    kind: "plan",
    learn: toLearn(await getExamPlan("essay"), { end: "essay" }),
  }),
  "plan-exam-0": async () => ({ kind: "plan", learn: toLearn(await getExamPlan("exam")) }),
  "plan-grow-your-business": async () => ({
    kind: "plan",
    learn: toLearn(await getSolutionPlan("grow-your-business")),
  }),
  "plan-language-learning": async () => ({
    kind: "plan",
    learn: toLearn(await getSolutionPlan("language-learning"), { stageEnd: "call" }),
  }),
  "plan-learn-anything": async () => ({
    kind: "plan",
    learn: toLearn(await getSolutionPlan("learn-anything")),
  }),
  "plan-material": getMaterialPlanStory,
  "plan-mistakes": async () => ({
    kind: "plan",
    learn: toLearn(await getCostsPlan(), { mistakes: true }),
  }),
  "plan-mock": async () => {
    const [plan, mock] = await Promise.all([getExamPlan("exam"), getMockStory()]);

    return {
      kind: "plan",
      learn: toLearn(plan, { end: "mock", mockQuestions: mock.result.total }),
    };
  },
  "plan-path": async () => ({ kind: "planPath", stages: await getPathStages() }),
  "plan-review": async () => ({
    kind: "plan",
    learn: toLearn(await getExamPlan("exam"), { end: "review" }),
  }),
  "plan-school-and-college": async () => ({
    kind: "plan",
    learn: toLearn(await getSolutionPlan("school-and-college")),
  }),
  reminders: async () => ({ kind: "reminders", reminder: await getReminderStory() }),
  "review-question": async () => lessonStory(await getReviewLesson()),
  "school-lesson-heard": async () => lessonStory(await getCookieLesson(), { answered: "selected" }),
  "test-out": () => Promise.resolve({ kind: "testOut", testOut: getTestOutStory() }),
  "tutor-another": async () => ({ kind: "tutor", tutor: await getTutorStory("another") }),
  "tutor-customers": async () => ({ kind: "tutor", tutor: await getTutorStory("customers") }),
  "tutor-light": async () => ({ kind: "tutor", tutor: await getTutorStory("light") }),
  "tutor-memory": async () => ({ aboutYou: await getMemoryStory(), kind: "memory" }),
  "tutor-practice": async () => ({ kind: "tutor", tutor: await getTutorStory("practice") }),
  "tutor-school": async () => ({ kind: "tutor", tutor: await getTutorStory("rows") }),
  "tutor-way": async () => ({ kind: "tutor", tutor: await getTutorStory("way") }),
  "understood-biology": async () => ({
    kind: "understood",
    understood: await getUnderstoodStory("biology"),
  }),
  "understood-marketing": async () => ({
    kind: "understood",
    understood: await getUnderstoodStory("marketing"),
  }),
  "understood-notes": async () => ({
    kind: "understood",
    understood: await getUnderstoodStory("notes"),
  }),
  "understood-school": async () => ({
    kind: "understood",
    understood: await getUnderstoodStory("school"),
  }),
  "writing-result": async () => ({ kind: "writing", writing: await getWritingStory() }),
  "writing-structure": () => getCriterionStory(["structure", "language"]),
  "writing-target": async () => ({ card: await getTargetLanguageCard(), kind: "criterion" }),
};

export function getDemoStory(screen: DemoScreen): Promise<DemoStory> {
  return STORIES[screen]();
}

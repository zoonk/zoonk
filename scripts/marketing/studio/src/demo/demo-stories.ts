import { type MorePlansSolution, getMorePlans } from "@/components/demo/demo-plans-story";
import "server-only";
import { type DemoUnderstoodStory, getUnderstoodStory } from "@/components/demo/demo-study-story";
import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import completionStories from "@zoonk/core/fixtures/completion-stories.json";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import {
  type CompletionStory,
  completionStorySchema,
} from "@zoonk/core/sessions/completion-story-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { type MindMapsPage } from "@zoonk/learn/mind-maps/_utils/mind-maps-page";
import { getCallStory, getSpeakingTaskStory } from "./demo-call-story";
import { getCertificateStory } from "./demo-certificate-story";
import { getDialogueLesson } from "./demo-dialogue-story";
import { type DemoDuelStory, getDuelStory } from "./demo-duel-story";
import { type DemoLessonStory, getExamLesson } from "./demo-exam-lesson";
import { getGuitarHoldLesson, getGuitarLesson } from "./demo-guitar-story";
import {
  getMapLesson,
  getPianoLesson,
  getRodsLesson,
  getSketchLesson,
  getSpeechLesson,
  getStoryLesson,
} from "./demo-hands-on";
import { getBudgetLesson, getDiscountLesson } from "./demo-lesson-practice";
import {
  getCustomersLesson,
  getLightLesson,
  getMatrixReviewLesson,
  getSqlLesson,
} from "./demo-lesson-stories";
import { getMindMapsStory } from "./demo-mind-maps-story";
import { type DemoMockStory, getMockStory } from "./demo-mock";
import { getPercentScreens, getReviewLesson } from "./demo-percent-story";
import { type DemoPlanPathStory, getPlanPathStory } from "./demo-plan-path-story";
import { getExamPlan, getMaterialPlan, getSolutionPlan, toToday } from "./demo-plan-story";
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
import {
  type DemoCriterionCard,
  type DemoWritingStory,
  getWritingStory,
} from "./demo-writing-story";
import { getTargetLanguageCard } from "./demo-writing-target-story";
import { getPaintLesson } from "./school-lesson-story";
import { type DemoScreen } from "./screens";

export type DemoStory =
  | { kind: "call"; call: LanguageConversationView }
  | { kind: "certificate"; facts: CertificateFacts }
  | { kind: "criterion"; card: DemoCriterionCard }
  | { kind: "duel"; duel: DemoDuelStory }
  | {
      kind: "lesson";
      answered: boolean | "selected";
      finished: CompletionStory | null;
      lesson: DemoLessonStory;
      tutor: DemoLessonTutor;
    }
  | { kind: "level"; level: DemoLevelStory }
  | { kind: "mockReview"; review: DemoReviewStory }
  | { aboutYou: DemoAboutYou; kind: "memory" }
  | { kind: "mindMaps"; mindMaps: MindMapsPage }
  | { kind: "mock"; mock: DemoMockStory }
  | { kind: "notebook"; notebook: DemoNotebookStory }
  | { kind: "plan"; today: GoalTodayView }
  | { kind: "planPath"; path: DemoPlanPathStory }
  | { kind: "reminders"; reminder: StudyReminderView }
  | { kind: "testOut"; testOut: DemoTestOutStory }
  | { kind: "tutor"; tutor: DemoTutorStory }
  | { kind: "understood"; understood: DemoUnderstoodStory }
  | { kind: "writing"; writing: DemoWritingStory }
  | { kind: "writingCriterion"; grade: WritingResult };

async function getMorePlanStory(slug: MorePlansSolution, index: 0 | 1): Promise<DemoStory> {
  const plans = await getMorePlans(slug);
  const stageEnd = slug === "language-learning" ? "call" : "trickster";
  return { kind: "plan", today: toToday(plans[index], { stageEnd }) };
}

async function getMaterialPlanStory(): Promise<DemoStory> {
  const { goal, understood } = await getUnderstoodStory("biology");
  const plan = await getMaterialPlan(goal, understood.draft.title);
  return { kind: "plan", today: toToday(plan) };
}

async function lessonStory(
  lesson: DemoLessonStory,
  {
    answered = false,
    finished = false,
  }: { answered?: boolean | "selected"; finished?: boolean } = {},
): Promise<DemoStory> {
  return {
    answered,
    // A lesson in a plan ends on its stage: core's lesson that moves stage 2 on, 5 lessons from its end.
    finished: finished
      ? completionStorySchema.parse(completionStories["plain-lesson"].story)
      : null,
    kind: "lesson",
    lesson,
    tutor: await getLessonTutor(lesson.tutor),
  };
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
  "lesson-budget": async () => lessonStory(await getBudgetLesson()),
  "lesson-chart": async () => lessonStory(await getPercentLesson("chart")),
  "lesson-customers": async () => lessonStory(await getCustomersLesson()),
  "lesson-dialogue": async () => lessonStory(await getDialogueLesson()),
  "lesson-done": async () => lessonStory(await getPercentLesson("chart"), { finished: true }),
  "lesson-guitar": async () => lessonStory(await getGuitarLesson()),
  "lesson-guitar-hold": async () => lessonStory(await getGuitarHoldLesson()),
  "lesson-light": async () => lessonStory(await getLightLesson()),
  "lesson-map": async () => lessonStory(await getMapLesson(), { answered: "selected" }),
  "lesson-piano": async () => lessonStory(await getPianoLesson()),
  "lesson-rods": async () => lessonStory(await getRodsLesson(), { answered: "selected" }),
  "lesson-sketch": async () => lessonStory(await getSketchLesson()),
  "lesson-speech": async () => lessonStory(await getSpeechLesson()),
  "lesson-sql": async () => lessonStory(await getSqlLesson()),
  "lesson-story": async () => lessonStory(await getStoryLesson()),
  "lesson-try": async () => lessonStory(await getDiscountLesson()),
  "lesson-worked": async () => lessonStory(await getPercentLesson("worked")),
  "level-result": async () => ({ kind: "level", level: await getLevelStory() }),
  "mind-maps-page": async () => ({ kind: "mindMaps", mindMaps: await getMindMapsStory() }),
  mistake: async () => lessonStory(await getExamLesson(), { answered: true }),
  "mock-result": async () => ({ kind: "mock", mock: await getMockStory() }),
  "mock-review": async () => ({ kind: "mockReview", review: await getMockReviewStory("percent") }),
  "mock-review-school": async () => ({
    kind: "mockReview",
    review: await getMockReviewStory("linearAlgebra"),
  }),
  notebook: async () => ({ kind: "notebook", notebook: await getNotebookStory() }),
  "plan-call": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("language-learning"), { end: "call" }),
  }),
  "plan-career-change": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("career-change")),
  }),
  "plan-career-change-2": () => getMorePlanStory("career-change", 1),
  "plan-essay": async () => ({
    kind: "plan",
    today: toToday(await getExamPlan("essay"), { end: "essay" }),
  }),
  "plan-exam-0": async () => ({ kind: "plan", today: toToday(await getExamPlan("exam")) }),
  "plan-grow-your-business": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("grow-your-business")),
  }),
  "plan-language-learning": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("language-learning"), { stageEnd: "call" }),
  }),
  "plan-language-learning-1": () => getMorePlanStory("language-learning", 0),
  "plan-learn-anything": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("learn-anything")),
  }),
  "plan-learn-anything-1": () => getMorePlanStory("learn-anything", 0),
  "plan-learn-anything-2": () => getMorePlanStory("learn-anything", 1),
  "plan-material": getMaterialPlanStory,
  "plan-mistakes": async () => {
    const [, plan] = await getMorePlans("grow-your-business");
    return { kind: "plan", today: toToday(plan, { mistakes: true }) };
  },
  "plan-mock": async () => {
    const [plan, mock] = await Promise.all([getExamPlan("exam"), getMockStory()]);

    return {
      kind: "plan",
      today: toToday(plan, { end: "mock", mockQuestions: mock.result.total }),
    };
  },
  "plan-path": async () => ({ kind: "planPath", path: await getPlanPathStory() }),
  "plan-school-and-college": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("school-and-college")),
  }),
  "plan-school-and-college-2": () => getMorePlanStory("school-and-college", 1),
  "plan-trickster": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("learn-anything"), { end: "trickster" }),
  }),
  reminders: async () => ({ kind: "reminders", reminder: await getReminderStory("19:00") }),
  "reminders-anything": async () => ({
    kind: "reminders",
    reminder: await getReminderStory("12:15"),
  }),
  "reminders-language": async () => ({
    kind: "reminders",
    reminder: await getReminderStory("07:30"),
  }),
  "review-exam": async () => lessonStory(await getExamLesson("price")),
  "review-maps": async () => lessonStory(await getExamLesson("growth")),
  "review-question": async () => lessonStory(await getReviewLesson()),
  "review-school": async () => lessonStory(await getMatrixReviewLesson()),
  "school-lesson": async () => lessonStory(await getPaintLesson()),
  "test-out": () => Promise.resolve({ kind: "testOut", testOut: getTestOutStory() }),
  "tutor-another": async () => ({ kind: "tutor", tutor: await getTutorStory("another") }),
  "tutor-customers": async () => ({ kind: "tutor", tutor: await getTutorStory("customers") }),
  "tutor-light": async () => ({ kind: "tutor", tutor: await getTutorStory("light") }),
  "tutor-memory": async () => ({ aboutYou: await getMemoryStory(), kind: "memory" }),
  "tutor-practice": async () => ({ kind: "tutor", tutor: await getTutorStory("practice") }),
  "tutor-school": async () => ({ kind: "tutor", tutor: await getTutorStory("rows") }),
  "tutor-sql": async () => ({ kind: "tutor", tutor: await getTutorStory("sql") }),
  "tutor-way": async () => ({ kind: "tutor", tutor: await getTutorStory("way") }),
  "tutor-why": async () => ({ kind: "tutor", tutor: await getTutorStory("why") }),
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
  "writing-arguments": () => getCriterionStory(["arguments"]),
  "writing-result": async () => ({ kind: "writing", writing: await getWritingStory() }),
  "writing-structure": () => getCriterionStory(["structure", "language"]),
  "writing-target": async () => ({ card: await getTargetLanguageCard(), kind: "criterion" }),
};

export function getDemoStory(screen: DemoScreen): Promise<DemoStory> {
  return STORIES[screen]();
}

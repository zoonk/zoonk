import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { type DemoScreen } from "@/lib/public/demo-screens";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getExampleExams } from "@/lib/public/examples/exams";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type SolutionSlug } from "@/lib/public/marketing-pages";
import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import todayFixtures from "@zoonk/core/fixtures/today.json";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { type MemoryView } from "@zoonk/core/memory/memory-contract";
import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { goalNextSchema } from "@zoonk/core/sets/set-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { todayViewSchema } from "@zoonk/core/view-models/today/today-contract";
import { getExtracted } from "next-intl/server";
import { getCallStory, getSpeakingTaskStory } from "./demo-call-story";
import { getCertificateStory } from "./demo-certificate-story";
import { type DemoDuelStory, getDuelStory } from "./demo-duel-story";
import { type DemoLessonStory, getExamLesson } from "./demo-exam-lesson";
import { type DemoMockStory, getMockStory } from "./demo-mock";
import {
  type DemoNotebookStory,
  type DemoUnderstoodStory,
  getNotebookStory,
  getReminderStory,
  getUnderstoodStory,
} from "./demo-study-story";
import { type DemoTutorStory, getMemoryStory, getTutorStory } from "./demo-tutor-story";
import {
  type DemoCriterionCard,
  type DemoWritingStory,
  getWritingStory,
} from "./demo-writing-story";

/** A plan's next lessons, as the learner's Today shows them: done, next, after, then a practice. */
type DemoPlan = { goal: string; lessons: ExampleLessons };

export type DemoStory =
  | { kind: "call"; call: LanguageConversationView }
  | { kind: "certificate"; facts: CertificateFacts }
  | { kind: "criterion"; card: DemoCriterionCard }
  | { kind: "duel"; duel: DemoDuelStory }
  | { kind: "lesson"; answered: boolean; lesson: DemoLessonStory }
  | { kind: "memory"; memory: MemoryView }
  | { kind: "mock"; mock: DemoMockStory }
  | { kind: "notebook"; notebook: DemoNotebookStory }
  | { kind: "plan"; today: GoalTodayView }
  | { kind: "reminders"; reminder: StudyReminderView }
  | { kind: "tutor"; tutor: DemoTutorStory }
  | { kind: "understood"; understood: DemoUnderstoodStory }
  | { kind: "writing"; writing: DemoWritingStory };

type PlanSolution = Exclude<SolutionSlug, "exam-prep">;

/**
 * The Today every platform's tests draw (core's `today.json`, a learner partway through a set),
 * with this example's lessons in it: the first done, the second next, a practice after the third.
 */
function toToday({ goal, lessons }: DemoPlan): GoalTodayView {
  const fixture = todayFixtures["mid-set"];
  const base = todayViewSchema.parse(fixture);
  const next = goalNextSchema.parse(fixture.next);

  if (next.status !== "set") {
    throw new Error("The mid-set fixture has no set");
  }

  const stops = next.set.stops.map((stop, index) => ({
    ...stop,
    summary: null,
    title: stop.kind === "lesson" ? (lessons.titles[index] ?? stop.title) : stop.title,
  }));

  return {
    ...base,
    allowance: null,
    exam: null,
    goal: { ...base.goal, displayName: goal, title: goal },
    insight: null,
    next: {
      ...next,
      following: next.following && { ...next.following, title: lessons.next },
      set: { ...next.set, stops, title: lessons.title },
    },
    notice: null,
    suggestedGoal: null,
    uploadRequest: null,
  };
}

/** Each solution's example goal and the lessons its plan opens on, as examples in the page's language. */
async function getSolutionPlan(slug: PlanSolution): Promise<DemoPlan> {
  const [t, locale, goals] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
  ]);

  const { career, topic } = getLocaleExampleSet(locale);

  const plans: Record<PlanSolution, ExampleLessons> = {
    "career-change": {
      next: career.topics[2].title,
      title: career.topics[0].title,
      titles: [
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Matching rows from two tables",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "When a row has no match",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Joining a table to itself",
        }),
      ],
    },
    "grow-your-business": {
      next: t({
        description: "A lesson's title in an example study plan on a public page.",
        message: "Your first offer",
      }),
      title: t({
        description: "A lesson's title in an example study plan on a public page.",
        message: "Finding your first customers",
      }),
      titles: [
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Who has the problem you solve",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Where they already look",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Starting the first conversation",
        }),
      ],
    },
    "language-learning": {
      next: t({
        description: "A lesson's title in an example study plan on a public page.",
        message: "Renting a place to live",
      }),
      title: t({
        description: "A lesson's title in an example study plan on a public page.",
        message: "Getting around the city",
      }),
      titles: [
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Asking for directions",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Buying a ticket",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Taking a taxi",
        }),
      ],
    },
    "learn-anything": {
      next: topic.chapters[2],
      title: topic.chapters[1],
      titles: [
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "The double-slit experiment",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Light that comes in packets",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Both at once",
        }),
      ],
    },
    "school-and-college": {
      next: t({
        description: "A lesson's title in an example study plan on a public page.",
        message: "Determinants",
      }),
      title: t({
        description: "A lesson's title in an example study plan on a public page.",
        message: "Systems of equations",
      }),
      titles: [
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Writing a system as a matrix",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Row reduction",
        }),
        t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "When there's no solution",
        }),
      ],
    },
  };

  return { goal: goals[slug], lessons: plans[slug] };
}

async function getExamPlan(index: 0 | 1 | 2): Promise<DemoPlan> {
  const [locale, goals] = await Promise.all([getAppLocale(), getExampleGoals()]);
  const exam = getExampleExams({ firstGoal: goals["exam-prep"], locale })[index];
  return { goal: exam.goal, lessons: exam.lessons };
}

async function getCriterionStory(id: string): Promise<DemoStory> {
  const { cards } = await getWritingStory();
  const card = cards.find((item) => item.id === id);

  if (!card) {
    throw new Error(`No example criterion ${id}`);
  }

  return { card, kind: "criterion" };
}

const STORIES: Readonly<Record<DemoScreen, () => Promise<DemoStory>>> = {
  call: async () => ({ call: await getCallStory({ completed: false }), kind: "call" }),
  "call-feedback": async () => ({ call: await getCallStory({ completed: true }), kind: "call" }),
  "call-speaking-task": async () => ({ call: await getSpeakingTaskStory(), kind: "call" }),
  "certificate-course": async () => ({
    facts: await getCertificateStory("course"),
    kind: "certificate",
  }),
  "certificate-language": async () => ({
    facts: await getCertificateStory("languageLevel"),
    kind: "certificate",
  }),
  duel: async () => ({ duel: await getDuelStory({ won: false }), kind: "duel" }),
  "duel-won": async () => ({ duel: await getDuelStory({ won: true }), kind: "duel" }),
  "exam-question": async () => ({ answered: false, kind: "lesson", lesson: await getExamLesson() }),
  mistake: async () => ({ answered: true, kind: "lesson", lesson: await getExamLesson() }),
  "mock-result": async () => ({ kind: "mock", mock: await getMockStory() }),
  notebook: async () => ({ kind: "notebook", notebook: await getNotebookStory() }),
  "plan-career-change": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("career-change")),
  }),
  "plan-exam-0": async () => ({ kind: "plan", today: toToday(await getExamPlan(0)) }),
  "plan-exam-1": async () => ({ kind: "plan", today: toToday(await getExamPlan(1)) }),
  "plan-exam-2": async () => ({ kind: "plan", today: toToday(await getExamPlan(2)) }),
  "plan-grow-your-business": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("grow-your-business")),
  }),
  "plan-language-learning": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("language-learning")),
  }),
  "plan-learn-anything": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("learn-anything")),
  }),
  "plan-school-and-college": async () => ({
    kind: "plan",
    today: toToday(await getSolutionPlan("school-and-college")),
  }),
  reminders: async () => ({ kind: "reminders", reminder: await getReminderStory() }),
  "tutor-another": async () => ({ kind: "tutor", tutor: await getTutorStory("another") }),
  "tutor-memory": async () => ({ kind: "memory", memory: await getMemoryStory() }),
  "tutor-practice": async () => ({ kind: "tutor", tutor: await getTutorStory("practice") }),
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
  "writing-arguments": () => getCriterionStory("arguments"),
  "writing-language": () => getCriterionStory("language"),
  "writing-result": async () => ({ kind: "writing", writing: await getWritingStory() }),
  "writing-structure": () => getCriterionStory("structure"),
};

export function getDemoStory(screen: DemoScreen): Promise<DemoStory> {
  return STORIES[screen]();
}

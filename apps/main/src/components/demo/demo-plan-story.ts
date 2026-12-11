import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getExampleExams } from "@/lib/public/examples/exams";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type SolutionSlug } from "@/lib/public/marketing-pages";
import todayFixtures from "@zoonk/core/fixtures/today.json";
import { goalNextSchema } from "@zoonk/core/sets/set-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { todayViewSchema } from "@zoonk/core/view-models/today/today-contract";
import { getExtracted } from "next-intl/server";

/** A plan's next lessons, as the learner's Today shows them: done, next, after, then a practice. */
export type DemoPlan = { goal: string; lessons: ExampleLessons };

export type PlanSolution = Exclude<SolutionSlug, "exam-prep">;

/** What can end a set in place of its practice: the Trickster's fight, a mock, a call or an essay. */
export type DemoSetEnd = "call" | "essay" | "mock" | "trickster";

/**
 * The Today every platform's tests draw (core's `today.json`, a learner partway through a set),
 * with this example's lessons in it: the first done, the second next, a practice after the third,
 * or what `end` names in the practice's place.
 */
export function toToday({ goal, lessons }: DemoPlan, end?: DemoSetEnd): GoalTodayView {
  const fixture = todayFixtures["mid-set"];
  const base = todayViewSchema.parse(fixture);
  const next = goalNextSchema.parse(fixture.next);

  if (next.status !== "set") {
    throw new Error("The mid-set fixture has no set");
  }

  const stops = next.set.stops.map((stop, index) => ({
    ...stop,
    ...(end && stop.kind === "practice" ? { key: end, kind: end, questions: null } : {}),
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
    uploadRequest: null,
  };
}

/**
 * A plan's first set before anything in it is done, as Today shows it: these lessons under the set's
 * name, the first one next, no review and nothing after them.
 */
export function toFirstToday({
  lessons,
  title,
}: {
  lessons: readonly { id: string; title: string }[];
  title: string;
}): GoalTodayView {
  const base = todayViewSchema.parse(todayFixtures["mid-set"]);
  const next = goalNextSchema.parse(todayFixtures["mid-set"].next);
  const template = next.status === "set" ? next.set.stops[0] : undefined;

  if (next.status !== "set" || !template) {
    throw new Error("The mid-set fixture has no set");
  }

  const stops = lessons.map((lesson) => ({
    ...template,
    answeredShare: 0,
    blockId: null,
    canSkip: true,
    hold: null,
    key: `lesson:${lesson.id}`,
    lessonId: lesson.id,
    planItemId: null,
    sessionId: null,
    status: "todo" as const,
    summary: null,
    title: lesson.title,
    wait: null,
  }));

  return {
    ...base,
    allowance: null,
    exam: null,
    insight: null,
    next: {
      ...next,
      following: null,
      nextKey: stops[0]?.key ?? null,
      review: null,
      set: { ...next.set, stops, title },
    },
    notice: null,
    uploadRequest: null,
  };
}

/** Each solution's example goal and the lessons its plan opens on, as examples in the page's language. */
export async function getSolutionPlan(slug: PlanSolution): Promise<DemoPlan> {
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

export async function getExamPlan(index: 0 | 1 | 2): Promise<DemoPlan> {
  const [locale, goals] = await Promise.all([getAppLocale(), getExampleGoals()]);
  const exam = getExampleExams({ firstGoal: goals["exam-prep"], locale })[index];
  return { goal: exam.goal, lessons: exam.lessons };
}

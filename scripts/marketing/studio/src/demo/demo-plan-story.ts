import { type MorePlans } from "@/components/demo/demo-plans-story";
import "server-only";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type SolutionSlug } from "@/lib/public/marketing-pages";
import goalNextFixtures from "@zoonk/core/fixtures/goal-next.json";
import todayFixtures from "@zoonk/core/fixtures/today.json";
import { type GoalStop, goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { todayViewSchema } from "@zoonk/core/view-models/today/today-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";

/** A plan's next lessons, as the learner's Today shows them: done, next, after. */
type DemoPlan = { goal: string; lessons: ExampleLessons };

type PlanSolution = Exclude<SolutionSlug, "exam-prep">;

/** A unit's call, as long as the example call (`demo-call-story.ts`) lasts. */
const CALL_MINUTES = 3;

/** What ends the stage: its fight or a language unit's call. */
type DemoStageEnd = "call" | "trickster";

/** A long task Today serves alone, between blocks: a mock or an essay. */
type DemoLongTask = "essay" | "mock";

/** What Today shows after the block's lessons, or alone. */
type DemoSetEnd = "call" | DemoLongTask;

/** Lessons studied in the stage before a block that ends it, so its three lessons finish the stage. */
const LESSONS_BEFORE_STAGE_END = 6;

/** Lessons studied in the stage when a long task comes up, between its blocks. */
const LESSONS_BEFORE_LONG_TASK = 5;

function isLongTask(end: DemoSetEnd | undefined): end is DemoLongTask {
  return end === "essay" || end === "mock";
}

/** Lessons studied in the stage before Today's block: none before a block that only starts it. */
function getLessonsBefore(end: DemoSetEnd | undefined): number {
  if (isLongTask(end)) {
    return LESSONS_BEFORE_LONG_TASK;
  }

  return end ? LESSONS_BEFORE_STAGE_END : 0;
}

/**
 * The Today every platform's tests draw (core's `today.json`, a learner partway through a block),
 * with this example's lessons in it: the stage it sits in, the first lesson done, the second next,
 * the third after it. `end` puts a unit's call after them, the block that ends the stage, or serves
 * a mock or an essay alone, as Today does a long task. `stageEnd` is what ends
 * the stage: a language plan's ends with a call. `mistakes` shows a stage's start instead (core's
 * `mistakes-waiting`): nothing done yet, the day's ten mistakes beside what's next.
 */
export function toToday(
  { goal, lessons }: DemoPlan,
  {
    end,
    mistakes = false,
    mockQuestions,
    stageEnd = end === "call" ? "call" : "trickster",
  }: {
    end?: DemoSetEnd;
    mistakes?: boolean;
    /** The mock's questions, as the page's mock result counts them. */
    mockQuestions?: number;
    stageEnd?: DemoStageEnd;
  } = {},
): GoalTodayView {
  const fixture = todayFixtures["mid-block"];
  const base = todayViewSchema.parse(fixture);
  const next = goalNextSchema.parse(mistakes ? goalNextFixtures["mistakes-waiting"] : fixture.next);

  const stage = "stage" in next ? next.stage : null;
  const stageFinish = stage?.end;

  if (next.status !== "study" || !stage || !stageFinish) {
    throw new Error("The Today fixture has no block in a stage");
  }

  const lessonStops = next.block.stops.map((stop, index) => ({
    ...stop,
    summary: null,
    title: lessons.titles[index] ?? stop.title,
  }));

  const [template] = lessonStops;

  const stops: GoalStop[] =
    end === "call" && template
      ? [
          ...lessonStops,
          {
            ...template,
            closes: "stage",
            key: `${end}:${stage.number}`,
            kind: end,
            lessonId: null,
            minutes: CALL_MINUTES,
            status: "todo",
            title: null,
          },
        ]
      : lessonStops;

  const longTask = longTaskStop(end === "essay" ? "essay" : "mock", mockQuestions);

  const lessonsBefore = getLessonsBefore(end);

  return {
    ...base,
    allowance: null,
    exam: null,
    goal: { ...base.goal, displayName: goal, title: goal },
    next: {
      ...next,
      block: isLongTask(end)
        ? { kind: "longTask", stops: [longTask], subject: null, title: null }
        : { ...next.block, stops, title: lessons.title },
      following: next.following && { ...next.following, title: lessons.next },
      nextKey: isLongTask(end) ? longTask.key : next.nextKey,
      review: isLongTask(end) ? null : next.review,
      stage: {
        ...stage,
        end: { ...stageFinish, kind: stageEnd, stopKey: `${stageEnd}:${stage.number}` },
        lessonsDone: Math.min(stage.lessonsDone + lessonsBefore, stage.lessonsTotal),
      },
    },
    notice: null,
    uploadRequest: null,
  };
}

/**
 * Today's long task as core's `mock-next` fixture serves it: a mock of the exam's whole paper, with
 * the questions the page's own mock result counts, or an essay.
 */
function longTaskStop(kind: DemoLongTask, questions = 0): GoalStop {
  const next = goalNextSchema.parse(todayFixtures["mock-next"].next);
  const [mock] = next.status === "study" ? next.block.stops : [];

  if (!mock) {
    throw new Error("The mock-next fixture has no long task");
  }

  return kind === "mock"
    ? { ...mock, minutes: null, questions: questions || null }
    : { ...mock, fullPaper: false, key: "essay:15", kind, minutes: null, questions: null };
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
      next: career.topics[1],
      title: career.topics[0],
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
          message: "When there’s no solution",
        }),
      ],
    },
  };

  return { goal: goals[slug], lessons: plans[slug] };
}

export async function getExamPlan(kind: "essay" | "exam"): Promise<DemoPlan> {
  const locale = await getAppLocale();
  const { exam, writing } = getLocaleExampleSet(locale);
  return kind === "essay" ? writing : exam;
}
/** The plan a file starts: its chapter, the next lessons from it, then the chapter after. */
export async function getMaterialPlan(goal: string, title: string): Promise<MorePlans[number]> {
  const t = await getExtracted("marketing");

  return {
    goal,
    lessons: {
      next: t({
        description:
          "A lesson's title in an example study plan built from a biology file, on a public page.",
        message: "How cells divide",
      }),
      title,
      titles: [
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "What a cell is made of",
        }),
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "The cell membrane",
        }),
        t({
          description:
            "A lesson's title in an example study plan built from a biology file, on a public page.",
          message: "How cells get energy",
        }),
      ],
    },
  };
}

import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type SolutionSlug } from "@/lib/public/marketing-pages";
import goalNextFixtures from "@zoonk/core/fixtures/goal-next.json";
import todayFixtures from "@zoonk/core/fixtures/today.json";
import { type GoalStop, goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { type GoalTodayView } from "@zoonk/core/view-models/today/get-today";
import { todayViewSchema } from "@zoonk/core/view-models/today/today-contract";
import { getExtracted } from "next-intl/server";

/** A plan's next lessons, as the learner's Today shows them: done, next, after, then a practice. */
export type DemoPlan = { goal: string; lessons: ExampleLessons };

export type PlanSolution = Exclude<SolutionSlug, "exam-prep">;

/** A unit's call, as long as the example call (`demo-call-story.ts`) lasts. */
const CALL_MINUTES = 3;

/** What ends the block in place of its practice: the stage's fight or a language unit's call. */
type DemoBlockEnd = "call" | "trickster";

/** A long task Today serves alone, between blocks: a mock or an essay. */
type DemoLongTask = "essay" | "mock";

export type DemoSetEnd = DemoBlockEnd | DemoLongTask;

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
 * a practice after the third. `end` puts the stage's fight or a unit's call in the practice's
 * place, the block that ends the stage, or serves a mock or an essay alone, as Today does a long
 * task. `stageEnd` is what ends the stage: a language plan's ends with a call. `mistakes` shows the
 * stage's start instead (core's `mistakes-next`): nothing done yet, the goal's mistakes from earlier
 * days first.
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
    stageEnd?: DemoBlockEnd;
  } = {},
): GoalTodayView {
  const fixture = todayFixtures["mid-block"];
  const base = todayViewSchema.parse(fixture);
  const next = goalNextSchema.parse(mistakes ? goalNextFixtures["mistakes-next"] : fixture.next);

  const stage = "stage" in next ? next.stage : null;
  const stageFinish = stage?.end;

  if (next.status !== "study" || !stage || !stageFinish) {
    throw new Error("The Today fixture has no block in a stage");
  }

  const endsStage = end === "call" || end === "trickster";

  const closer = (stop: GoalStop): GoalStop =>
    endsStage && stop.kind === "practice"
      ? {
          ...stop,
          closes: "stage",
          key: `${end}:${stage.number}`,
          kind: end,
          minutes: end === "call" ? CALL_MINUTES : null,
          questions: null,
          stage: end === "trickster" ? stage.number : null,
        }
      : stop;

  const stops = next.block.stops.map((stop, index) => ({
    ...closer(stop),
    summary: null,
    title: stop.kind === "lesson" ? (lessons.titles[index] ?? stop.title) : stop.title,
  }));

  const longTask = longTaskStop(end === "essay" ? "essay" : "mock", mockQuestions);

  const lessonsBefore = getLessonsBefore(end);

  return {
    ...base,
    allowance: null,
    exam: null,
    goal: { ...base.goal, displayName: goal, title: goal },
    insight: null,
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

/** A plan's first stage, as core cuts it: its first block's lessons, the block after it and its size. */
export type FirstStage = {
  block: { lessons: readonly { id: string; title: string }[]; title: string };
  following: { lessons: number; title: string } | null;
  lessonsTotal: number;
};

/**
 * A plan's first day, as Today shows it: stage 1 with nothing done yet, its first block's lessons
 * under their chapter's name with the first one next, the block's practice, and the block after it.
 * A stage of one block ends with the Trickster's fight instead.
 */
export function toFirstToday({ block, following, lessonsTotal }: FirstStage): GoalTodayView {
  const base = todayViewSchema.parse(todayFixtures["first-day"]);
  const next = goalNextSchema.parse(todayFixtures["first-day"].next);
  const [template] = next.status === "study" ? next.block.stops : [];
  const practice = next.status === "study" ? next.block.stops.at(-1) : undefined;

  if (next.status !== "study" || !next.stage?.end || !template || !practice) {
    throw new Error("The first-day fixture has no block in a stage");
  }

  const lessons = block.lessons.map((lesson) => ({
    ...template,
    key: `lesson:${lesson.id}`,
    lessonId: lesson.id,
    planItemId: null,
    summary: null,
    title: lesson.title,
  }));

  const closer: GoalStop = following
    ? { ...practice, planItemId: null }
    : { ...practice, closes: "stage", key: "trickster:1", kind: "trickster", stage: 1 };

  return {
    ...base,
    allowance: null,
    exam: null,
    insight: null,
    next: {
      ...next,
      block: { ...next.block, stops: [...lessons, closer], title: block.title },
      following,
      nextKey: lessons[0]?.key ?? null,
      review: null,
      stage: { ...next.stage, lessonsDone: 0, lessonsTotal, number: 1 },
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

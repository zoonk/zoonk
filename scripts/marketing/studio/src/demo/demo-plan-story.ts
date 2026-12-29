import { type MorePlans } from "@/components/demo/demo-plans-story";
import "server-only";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type ExampleLessons } from "@/lib/public/examples/example-set";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type SolutionSlug } from "@/lib/public/marketing-pages";
import fixtures from "@zoonk/core/fixtures/learn.json";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { type GoalLearnView } from "@zoonk/core/view-models/learn/get-learn";
import { learnViewSchema } from "@zoonk/core/view-models/learn/learn-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getExtracted } from "next-intl/server";

/** A plan's next lessons, as the learner's Learn shows them: done, next, after. */
type DemoPlan = { goal: string; lessons: ExampleLessons };

type PlanSolution = Exclude<SolutionSlug, "exam-prep">;

/** What ends the stage: its fight or a language unit's call. */
type DemoStageEnd = "call" | "trickster";

/** A long task that comes before the lessons: a mock or an essay. */
type DemoLongTask = "essay" | "mock";

/** What closes the stage after its lessons, or comes before them. */
type DemoSetEnd = "call" | DemoLongTask;

function isLongTask(end: DemoSetEnd | undefined): end is DemoLongTask {
  return end === "essay" || end === "mock";
}

/**
 * The Learn every platform's tests draw (core's `learn.json`, a learner partway through a stage),
 * with this example's lessons in it: the first done, the second next, the third after it. `end`
 * closes the stage with a unit's call, or puts a mock or an essay first, as Learn does once one is
 * due. `stageEnd` is what closes a group: a language plan's ends with a call. `mistakes` offers the
 * day's ten mistakes under the stage.
 */
export function toLearn(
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
): GoalLearnView {
  const base = learnViewSchema.parse(fixtures[mistakes ? "mistakes-waiting" : "mid-stage"]);
  const { road, stage } = base;

  if (!road || !stage) {
    throw new Error("The Learn fixture has no stage on a road");
  }

  // An example's lessons have no pictures of their own, and the fixture's are another subject's.
  const stops = stage.stops
    .slice(0, lessons.titles.length)
    .map((stop, index) => ({
      ...stop,
      line: null,
      picture: null,
      summary: null,
      title: lessons.titles[index] ?? stop.title,
    }));

  const closers = road.stages.map((item) => ({
    ...item,
    closer: item.closer && { ...item.closer, kind: stageEnd },
    title: item.id === stage.id ? lessons.title : item.title,
  }));

  return {
    ...base,
    allowance: null,
    exam: null,
    goal: { ...base.goal, displayName: goal, title: goal },
    next: isLongTask(end)
      ? longTaskStop(end, mockQuestions)
      : (stops.find(({ key }) => key === base.next?.key) ?? null),
    road: { ...road, stages: closers },
    stage: { ...stage, stops, title: lessons.title },
    uploadRequest: null,
  };
}

/**
 * Learn's long task as core's fixtures serve it: a mock of the exam's whole paper, with the questions
 * the page's own mock result counts, or an essay.
 */
function longTaskStop(kind: DemoLongTask, questions = 0): GoalStop {
  const { next } = learnViewSchema.parse(fixtures[`${kind}-next`]);

  if (!next) {
    throw new Error(`The ${kind}-next fixture has nothing next`);
  }

  return kind === "mock" ? { ...next, minutes: null, questions: questions || null } : next;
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

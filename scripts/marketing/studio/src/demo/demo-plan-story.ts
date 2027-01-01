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
import { getSolutionCovers } from "./demo-plan-covers";

/** A plan's next lessons, as the learner's Learn shows them: done, next, after. */
export type DemoPlan = {
  goal: string;
  lessons: ExampleLessons;
  /** What makes someone open the next one. */
  line: string;
  /** Each lesson's drawing, by its file in Main's `lesson-icons`. */
  pictures: readonly [string, string, string];
};

export type PlanSolution = Exclude<SolutionSlug, "exam-prep">;

/** What ends the stage: its fight or a language unit's call. */
type DemoStageEnd = "call" | "trickster";

/** The mock whose result the exam page shows ("Mock exam 2"). */
const MOCK_NUMBER = 2;

/** What comes before the lessons once it's due. */
type DemoDueTask = "essay" | "mock" | "review";

/** What closes the stage after its lessons, or comes before them. */
type DemoSetEnd = "call" | DemoDueTask;

function isDueTask(end: DemoSetEnd | undefined): end is DemoDueTask {
  return end === "essay" || end === "mock" || end === "review";
}

/**
 * The Learn every platform's tests draw (core's `learn.json`, a learner partway through a stage),
 * with this example's lessons in it: the first done, the second next, the third after it. `end`
 * puts a mock, an essay or a review first, as Learn does once one is due, or finishes the lessons, with the
 * unit's call next. `stageEnd` is what closes a group: a language plan's ends with a call. `mistakes` offers the
 * day's ten mistakes under the stage.
 */
export function toLearn(
  { goal, lessons, line, pictures }: DemoPlan,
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
  const kind = mistakes ? "mistakes-waiting" : "mid-stage";
  const base = learnViewSchema.parse(fixtures[end === "call" ? "call-next" : kind]);
  const { road, stage } = base;

  if (!road || !stage) {
    throw new Error("The Learn fixture has no stage on a road");
  }

  // An essay goes by the test it practices, and comes before a stage on something else.
  const stageTitle = end === "essay" ? lessons.next : lessons.title;

  const stops = stage.stops
    .slice(0, lessons.titles.length)
    .map((stop, index) => ({
      ...stop,
      line: stop.key === base.next?.key ? line : null,
      picture: toPicture(pictures[index]),
      summary: null,
      title: lessons.titles[index] ?? stop.title,
    }));

  const closers = road.stages.map((item) => ({
    ...item,
    closer: item.closer && { ...item.closer, kind: stageEnd },
    title: item.id === stage.id ? stageTitle : item.title,
  }));

  const findNext = (): GoalStop | null => {
    if (isDueTask(end)) {
      const task = dueTaskStop(end, mockQuestions);
      return end === "essay" ? { ...task, title: lessons.title } : task;
    }

    return end === "call"
      ? base.next && { ...base.next, line }
      : (stops.find(({ key }) => key === base.next?.key) ?? null);
  };

  return {
    ...base,
    allowance: null,
    exam: null,
    goal: { ...base.goal, displayName: goal, title: goal },
    missions: [],
    next: findNext(),
    // A language counts its level's lessons.
    progress: base.progress && { ...base.progress, level: stageEnd === "call" ? "A1" : null },
    road: { ...road, stages: closers },
    stage: { ...stage, stops, title: stageTitle },
    uploadRequest: null,
  };
}

export function toPicture(name: string | undefined): GoalStop["picture"] {
  return name
    ? { smallUrl: `/lesson-icons/${name}-96.webp`, url: `/lesson-icons/${name}-256.webp` }
    : null;
}

/**
 * What's due as core's fixtures serve it. A mock is of the exam's whole paper, numbered as the page's
 * own mock result and with the questions it counts.
 */
function dueTaskStop(kind: DemoDueTask, questions = 0): GoalStop {
  const { next } = learnViewSchema.parse(fixtures[`${kind}-next`]);

  if (!next) {
    throw new Error(`The ${kind}-next fixture has nothing next`);
  }

  return kind === "mock"
    ? { ...next, minutes: null, number: MOCK_NUMBER, questions: questions || null, title: null }
    : next;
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

  const covers = await getSolutionCovers();

  return { goal: goals[slug], lessons: plans[slug], ...covers[slug] };
}

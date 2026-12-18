import { COMPARISON_TRADES } from "@/lib/comparisons/trade-defaults";
import { type Task } from "@/lib/types";
import {
  type GenerateGoalTutorAnswerParams,
  generateGoalTutorAnswer,
} from "@zoonk/ai/tasks/tutor/goal-tutor";
import {
  type GoalTutorAppToolResult,
  type GoalTutorPlanChangeResult,
} from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import {
  type GoalTutorLookUp,
  type GoalTutorLookUpResult,
} from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { listGoalTutorPages } from "@zoonk/ai/tasks/tutor/goal-tutor-pages";
import { type GoalTutorAppTool } from "@zoonk/ai/tasks/tutor/goal-tutor-tools";
import { type PlanChangeRequest } from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { createAnswerLinks } from "@zoonk/core/lesson-questions/tutor-app-links";
import { LEARNER_NEEDS_CASES } from "../lesson-question/learner-needs-cases";
import { QUANTUM_PLAN } from "../lesson-question/screen-contexts";
import { PLAIN_LANGUAGE_CRITERION } from "../plain-language-criterion";
import { TEST_CASES } from "./test-cases";

type GoalTutorOutput = {
  answer: string;
  links: { kept: string[]; removed: string[] } | null;
  lookUps: string | null;
  offeredTools: string | null;
  proposedChange: string | null;
  searches: string | null;
  toolResults: string | null;
};

type ProposedResult = Extract<GoalTutorPlanChangeResult, { status: "proposed" }>;

export type GoalTutorPlanChangeStandIn =
  | "unchanged"
  | Extract<GoalTutorPlanChangeResult, { status: "deepening" | "unchanged" }>
  | {
      cautions?: ProposedResult["cautions"];
      changes?: string;
      effect?: ProposedResult["effect"];
      entries?: ProposedResult["entries"];
      officialExamDate?: { date: string; source: string | null };
    };

type OfferedStandIn = Extract<GoalTutorAppToolResult, { status: "offered" }>["offered"] & {
  plusRequired?: true;
};

export type GoalTutorAppToolStandIn = Partial<
  Record<
    GoalTutorAppTool,
    OfferedStandIn | Extract<GoalTutorAppToolResult, { status: "unavailable" }>["reason"]
  >
>;

/** A lookup kind omitted by the case finds nothing. */
export type GoalTutorLookUpStandIn = Partial<Record<GoalTutorLookUp, GoalTutorLookUpResult>>;

type GoalTutorInput = Omit<
  GenerateGoalTutorAnswerParams,
  "countUnmetRequest" | "draw" | "links" | "lookUp" | "offerAppTool" | "proposeChange"
> & {
  /** An app tool omitted by the case is unavailable. */
  appTools?: GoalTutorAppToolStandIn;
  lookUps?: GoalTutorLookUpStandIn;
  planChange?: GoalTutorPlanChangeStandIn;
};

const NO_EFFECT = { topics: [] };

function standInAppTool({
  appTools,
  area,
  tool,
}: {
  appTools: GoalTutorAppToolStandIn | undefined;
  area: string | null;
  tool: GoalTutorAppTool;
}): GoalTutorAppToolResult {
  const answer = appTools?.[tool];

  if (answer === undefined || typeof answer === "string") {
    return { reason: answer ?? "unavailable", status: "unavailable", tool };
  }

  const { plusRequired, ...details } = answer;
  const offered = area ? { ...details, chapter: details.chapter ?? area } : details;

  return plusRequired
    ? { offered, plusRequired, status: "offered", tool }
    : { offered, status: "offered", tool };
}

/** The change as a reader checks it: each kind with the fields the buddy filled. */
function describeChanges(changes: readonly PlanChangeRequest[]): string {
  return changes
    .map(({ kind, ...fields }) => {
      const filled = Object.entries(fields).filter(([, value]) => value !== null);
      return `${kind}(${filled.map(([key, value]) => `${key}=${JSON.stringify(value)}`).join(", ")})`;
    })
    .join("; ");
}

function standInPlanChange({
  changes,
  planChange,
}: {
  changes: readonly PlanChangeRequest[];
  planChange?: GoalTutorPlanChangeStandIn;
}): GoalTutorPlanChangeResult {
  const included = changes.map(({ kind }) => ({ kind, result: "included" as const }));

  if (planChange === "unchanged") {
    return { entries: included, status: "unchanged" };
  }

  if (planChange && "status" in planChange) {
    return planChange;
  }

  return {
    cautions: planChange?.cautions ?? [],
    changes: planChange?.changes ?? describeChanges(changes),
    effect: planChange?.effect ?? NO_EFFECT,
    entries: planChange?.entries ?? included,
    officialExamDate: planChange?.officialExamDate ?? null,
    status: "proposed",
  };
}

async function generate({
  appTools,
  lookUps,
  planChange,
  ...input
}: GoalTutorInput & { model: string }) {
  const requests: string[] = [];
  const offers: string[] = [];
  const looked: string[] = [];
  const results: unknown[] = [];

  const { checkLinks, links } = createAnswerLinks(
    listGoalTutorPages({ selectedGoal: input.contextSnapshot.selectedGoal === true }),
  );

  const result = await generateGoalTutorAnswer({
    ...input,
    links,
    lookUp: ({ area, query, what }) => {
      const answer = lookUps?.[what] ?? { status: "notFound" as const, what };
      const asked = [area, query].filter(Boolean).join(", ");
      looked.push(`${what}${asked ? ` (${asked})` : ""}: ${answer.status}`);
      results.push(answer);
      return Promise.resolve(answer);
    },
    offerAppTool: ({ area, country, goal, tool, topic }) => {
      const answer = standInAppTool({ appTools, area, tool });
      const asked = [area, country, goal, topic].filter(Boolean).join(", ");
      const locked = answer.status === "offered" && answer.plusRequired ? " (locked: Plus)" : "";
      offers.push(`${tool}${asked ? ` (${asked})` : ""}: ${answer.status}${locked}`);
      results.push(answer);
      return Promise.resolve(answer);
    },
    countUnmetRequest: (kind) => {
      requests.push(`cantDo: ${kind}`);
      return Promise.resolve();
    },
    draw: ({ form, what }) => {
      offers.push(`draw ${form}: ${what}`);
      return Promise.resolve({ status: "drawing" as const });
    },
    proposeChange: ({ changes, teaching }) => {
      const plan = changes.length > 0 ? standInPlanChange({ changes, planChange }) : null;

      requests.push(
        [
          changes.length > 0 && describeChanges(changes),
          teaching && `teaching: "${teaching.sentence}" (${teaching.forms.join(", ")})`,
        ]
          .filter(Boolean)
          .join("; "),
      );

      const onScreen = Boolean(input.contextSnapshot.screen);
      const reach: ("lessons" | "screen")[] = onScreen ? ["screen", "lessons"] : ["lessons"];

      const answer = {
        plan,
        teaching: teaching ? { drawing: onScreen, reach, status: "proposed" as const } : null,
      };

      results.push(answer);
      return Promise.resolve(answer);
    },
  });

  const checked = checkLinks(result.data.answer);
  const hasLinks = checked.kept.length > 0 || checked.removed.length > 0;

  return {
    data: {
      answer: result.data.answer,
      links: hasLinks ? { kept: checked.kept, removed: checked.removed } : null,
      lookUps: looked.join(" | ") || null,
      offeredTools: offers.join(" | ") || null,
      proposedChange: requests.join(" | ") || null,
      searches: result.data.searches.join(" | ") || null,
      toolResults: results.length > 0 ? JSON.stringify(results) : null,
    },
    systemPrompt: result.systemPrompt,
    usage: result.usage,
    userPrompt: result.userPrompt,
  };
}

export const goalTutorTask: Task<GoalTutorInput, GoalTutorOutput> = {
  criteria: [PLAIN_LANGUAGE_CRITERION],
  description:
    "The learner's buddy as their tutor for a goal: answer doubts, explain the plan, and propose plan changes asked for in plain words",
  generate,
  id: "goal-tutor",
  latencyBudget: { p50: 8, p95: 15 },
  name: "Goal tutor",
  priorities: {
    comparison: {
      criteria: { plainLanguage: "counts" },
      preference: "separates",
      trade: COMPARISON_TRADES.private,
    },
    distribution: "private",
    first: "cost",
    reads: "A learner reads the buddy's streamed answer",
    reason:
      "One learner's chat: the cheapest model that matches quality, with a high prompt-cache rate",
    waits: "A learner waits: the answer streams in the request",
  },
  testCases: [
    ...TEST_CASES,
    ...LEARNER_NEEDS_CASES.map((testCase) => ({
      ...testCase,
      userInput: {
        contextSnapshot: { ...QUANTUM_PLAN, screen: testCase.userInput.contextSnapshot },
        learnerNeeds: testCase.userInput.learnerNeeds,
        priorTurns: [],
        question: testCase.userInput.question,
      },
    })),
  ],
};

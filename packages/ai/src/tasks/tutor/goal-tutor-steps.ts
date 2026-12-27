import { isJsonObject } from "@zoonk/utils/json";
import { type Reasoning } from "../../provider-options";
import { type FirstStep } from "./goal-tutor-search";

/**
 * A search, a lookup, a round of card tools, the answer, and one more round for an app tool after a
 * change (`changeFirst`). A search is a step of its own: its tool runs in the app.
 */
export const MAX_STEPS = 5;

export const SEARCH_TOOL = "searchWeb";
export const LOOKUP_TOOL = "lookUp";
const CARD_TOOLS = ["offerAppTool", "proposePlanChange"] as const;

type PreparedStep = {
  stepNumber: number;
  steps: readonly {
    staticToolResults: readonly { output: unknown; toolName: string }[];
    toolCalls: readonly { toolName: string }[];
  }[];
};

type StepRules<ToolName> = {
  firstStep: Promise<FirstStep>;
  /** An eval's own level, which every step keeps. */
  reasoning?: Reasoning;
  toolNames: readonly ToolName[];
};

function calledAny({ names, steps }: { names: readonly string[]; steps: PreparedStep["steps"] }) {
  return steps.some((step) => step.toolCalls.some((call) => names.includes(call.toolName)));
}

/**
 * Once a search found sources, the answer is in them: at its own level the model took 7.1 s p50 to
 * start writing and asked for lookups it didn't need, at `low` 0.9 s (26 Dec 2026). `low` reads what
 * a source states but often misses what one only implies, so it needs the search's ten sources.
 * Without sources it answers from memory, so it keeps its own level.
 */
const SOURCES_REASONING = "low" satisfies Reasoning;

function foundSources(steps: PreparedStep["steps"]): boolean {
  return steps.some((step) =>
    step.staticToolResults.some(
      ({ output, toolName }) =>
        toolName === SEARCH_TOOL && isJsonObject(output) && output.status === "found",
    ),
  );
}

/**
 * Every step sends the same tools, which a provider's cache keys on, except that steps after a
 * search or a lookup can't search: after a lookup, this keeps the model from even proposing what it
 * found. A request for a new goal gets its card before any words and never searches, even when the
 * search classifier would: setup reads the exam's notice, not the buddy. The last step only answers,
 * so a message never ends on tool calls.
 */
function createChooseTools<ToolName extends string>({ firstStep, toolNames }: StepRules<ToolName>) {
  return async ({ stepNumber, steps }: PreparedStep) => {
    if (stepNumber === MAX_STEPS - 1) {
      return { toolChoice: "none" as const };
    }

    const { newGoal, search } = await firstStep;

    if (newGoal && !calledAny({ names: CARD_TOOLS, steps })) {
      return { activeTools: [...CARD_TOOLS], toolChoice: "required" as const };
    }

    if (stepNumber === 0 && search) {
      return { toolChoice: { toolName: SEARCH_TOOL, type: "tool" } as const };
    }

    const noSearch = newGoal || calledAny({ names: [SEARCH_TOOL, LOOKUP_TOOL], steps });

    return noSearch ? { activeTools: toolNames.filter((name) => name !== SEARCH_TOOL) } : {};
  };
}

export function createPrepareStep<ToolName extends string>(rules: StepRules<ToolName>) {
  const chooseTools = createChooseTools(rules);

  return async (step: PreparedStep) => ({
    ...(await chooseTools(step)),
    ...(!rules.reasoning && foundSources(step.steps) ? { reasoning: SOURCES_REASONING } : {}),
  });
}

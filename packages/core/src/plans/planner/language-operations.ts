import { type GoalKind } from "@zoonk/db";
import { type PlanOperation } from "../plan-contract";
import { type PlanState } from "./plan-state";

type LanguageOperationResult = { error: "notLanguage" } | { state: PlanState };

export function applyLanguageOperation({
  goalKind,
  operation,
  state,
}: {
  goalKind: GoalKind;
  operation: Extract<PlanOperation, { kind: "setAim" | "setLanguageFocus" }>;
  state: PlanState;
}): LanguageOperationResult {
  if (goalKind !== "language") {
    return { error: "notLanguage" };
  }

  if (operation.kind === "setAim") {
    return {
      state: {
        ...state,
        goal: { ...state.goal, aim: operation.aim },
        settings: { ...state.settings, stopsAtAim: true },
      },
    };
  }

  return state.goal.languageFocus
    ? { state: { ...state, goal: { ...state.goal, languageFocus: operation.focus } } }
    : { error: "notLanguage" };
}

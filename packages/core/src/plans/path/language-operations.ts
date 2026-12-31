import { type GoalKind } from "@zoonk/db";
import { type PlanOperation } from "../plan-contract";
import { addChapterMoves, listMovedSkills } from "./chapter-moves";
import { type PlanState } from "./plan-state";

type LanguageOperationResult =
  | { error: "notLanguage" | "nothingLeft" | "unknownChapter" }
  | { state: PlanState };

type LanguageOperation = Extract<
  PlanOperation,
  { kind: "addEasyRound" | "moveChapters" | "setAim" | "setLanguageFocus" }
>;

function moveChapters({
  operation,
  state,
}: {
  operation: Extract<LanguageOperation, { kind: "moveChapters" }>;
  state: PlanState;
}): LanguageOperationResult {
  const topics = state.graph.skills.map((skill) => skill.skillId);
  const { moves: added } = operation;

  if (added.some(({ skillIds }) => skillIds.some((id) => !topics.includes(id)))) {
    return { error: "unknownChapter" };
  }

  const chapterMoves = addChapterMoves({ added, moves: state.settings.chapterMoves ?? [] });
  // One from before their start leaves the plan as it was without it.
  const out = listMovedSkills({ moves: chapterMoves.filter((move) => !move.chapterId), to: "out" });

  return topics.every((id) => out.has(id))
    ? { error: "nothingLeft" }
    : { state: { ...state, settings: { ...state.settings, chapterMoves } } };
}

export function applyLanguageOperation({
  goalKind,
  operation,
  state,
}: {
  goalKind: GoalKind;
  operation: LanguageOperation;
  state: PlanState;
}): LanguageOperationResult {
  if (goalKind !== "language") {
    return { error: "notLanguage" };
  }

  if (operation.kind === "addEasyRound") {
    const { id } = operation;

    return { state: { ...state, settings: { ...state.settings, easyRound: { id } } } };
  }

  if (operation.kind === "moveChapters") {
    return moveChapters({ operation, state });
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

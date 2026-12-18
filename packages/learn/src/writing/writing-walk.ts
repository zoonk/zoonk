import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { type ReactNode } from "react";
import { type StepsItem } from "../_components/steps";

export type WalkScreen = WritingResult["guide"]["steps"][number]["kind"] | "everything";

/**
 * The screens a result walks through: core's steps, then everything in one list. A zeroed answer
 * or one too short to grade ends on what to do, which holds the question and the text below it.
 */
export function getWalkScreens(grade: Pick<WritingResult, "guide">): WalkScreen[] {
  const steps = grade.guide.steps.map(({ kind }) => kind);
  const last = steps.at(-1);
  return last === "zero" || last === "short" ? steps : [...steps, "everything"];
}

/**
 * A rewrite has something to change: feedback to act on, or edits this device kept after the answer
 * was sent. With every criterion at its top award, every line read and nothing to correct, it has none.
 */
export function canRewrite(grade: Pick<WritingResult, "guide">, unsent: boolean): boolean {
  return unsent || grade.guide.steps.some(({ kind }) => kind !== "score");
}

/** Zeroed or too short: there's no grade to learn from, so a rewrite is the way on. */
export function isUngraded(grade: Pick<WritingResult, "guide">): boolean {
  return grade.guide.steps.some(({ kind }) => kind === "zero" || kind === "short");
}

/**
 * The walk as `Steps` takes it: each screen drawn by `renderScreen`, with the menu that skips to the
 * last one on every screen before it.
 */
export function toWalkItems({
  renderMenu,
  renderScreen,
  screens,
}: {
  renderMenu: (allFeedback: string | null) => ReactNode;
  renderScreen: (screen: WalkScreen) => ReactNode;
  screens: readonly WalkScreen[];
}): StepsItem[] {
  const last = screens.at(-1);

  return screens.map((screen) => ({
    content: renderScreen(screen),
    id: screen,
    menu: renderMenu(screen === last ? null : (last ?? null)),
  }));
}

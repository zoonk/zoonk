"use client";

import { createContext, use } from "react";

/**
 * What `Steps` tells what it draws, apart from `Steps` itself, so a piece that may sit inside steps
 * doesn't bring the steps with it to a page that draws none.
 */
export const StepsShownContext = createContext(1);

// oxlint-disable-next-line no-empty-function -- Outside any steps there's nowhere to go.
export const StepsGoToContext = createContext<(id: string) => void>(() => {});

/**
 * Moves to a step by its id, from anywhere in the steps: one of the current step's own first, so
 * a menu can jump to the end of the steps it sits over.
 */
export function useStepsGoTo(): (id: string) => void {
  return use(StepsGoToContext);
}

/** How many screens the steps around this are, at this width. */
export function useStepsShown(): number {
  return use(StepsShownContext);
}

"use client";

import { type ComponentType, type ReactNode, createContext, use } from "react";
import { type DayStep, type StudyDay } from "./session-types";

type DayStepOpenOutcome = "opened" | "left" | "saveFailed" | "openFailed";
export type DayStepOpen = (step: DayStep) => Promise<DayStepOpenOutcome>;

export type DayStepOpenerProps = {
  /** Runs first: the step opens only once it resolves true and the learner is still here. */
  beforeOpen: () => Promise<boolean>;
  children: (open: DayStepOpen) => ReactNode;
  day: StudyDay;
  goalId: string;
  /** Reads the day again when an open finds it changed. */
  refresh: () => void;
};

const DayStepOpenerContext = createContext<ComponentType<DayStepOpenerProps> | null>(null);

/** Pass a component defined at module level: it opens a day's step the way Today's rows do. */
export function DayStepOpenerProvider({
  children,
  opener,
}: {
  children: ReactNode;
  opener: ComponentType<DayStepOpenerProps>;
}) {
  return <DayStepOpenerContext value={opener}>{children}</DayStepOpenerContext>;
}

export function DayStepOpener(props: DayStepOpenerProps) {
  const Opener = use(DayStepOpenerContext);

  if (!Opener) {
    throw new Error("DayStepOpener must be used within a DayStepOpenerProvider");
  }

  // oxlint-disable-next-line react/static-components -- The host supplies a stable module-level opener through context; nothing is created here.
  return <Opener {...props} />;
}

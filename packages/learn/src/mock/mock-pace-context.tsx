"use client";

import { createContext, use, useState } from "react";
import { useTimeLeft } from "../_utils/use-time-left";
import { useMockScreen } from "./mock-context";
import { type MockPaceReading, type MockPaceVerdict, readMockPace } from "./mock-pace";
import { useSectionCounts } from "./mock-section-counts";

const MockPaceContext = createContext<MockPaceReading | null>(null);

function usePaceReading(): MockPaceReading | null {
  const { runner } = useMockScreen();
  const current = runner.view.current;
  const counts = useSectionCounts();
  const left = useTimeLeft({ deadline: current?.deadline });
  const [held, setHeld] = useState<MockPaceVerdict | null>(null);
  const answeredEssays = counts.essays - counts.blankEssays;

  const reading =
    current?.pace && left > 0 && !runner.moves.reviewing
      ? readMockPace({
          answered: { essays: answeredEssays, questions: counts.answered - answeredEssays },
          now: new Date(current.deadline).getTime() - left,
          pace: current.pace,
          previous: held,
          total: { essays: counts.essays, questions: counts.total - counts.essays },
        })
      : null;

  const verdict = reading?.verdict ?? null;

  if (verdict !== held) {
    setHeld(verdict);
  }

  return reading;
}

export function MockPaceProvider({ children }: { children: React.ReactNode }) {
  return <MockPaceContext value={usePaceReading()}>{children}</MockPaceContext>;
}

export function useMockPace(): MockPaceReading | null {
  return use(MockPaceContext);
}

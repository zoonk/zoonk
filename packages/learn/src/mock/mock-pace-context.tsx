"use client";

import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { createContext, use, useState } from "react";
import { useTimeLeft } from "../_utils/use-time-left";
import { useMockScreen } from "./mock-context";
import {
  type MockPaceReading,
  type MockPaceVerdict,
  readMockPace,
  timeOnQuestionMs,
} from "./mock-pace";
import { useSectionCounts } from "./mock-section-counts";

const MockPaceContext = createContext<MockPaceReading | null>(null);

function usePaceReading(): MockPaceReading | null {
  const { runner } = useMockScreen();
  const current = runner.view.current;
  const counts = useSectionCounts();
  const left = useTimeLeft({ deadline: current?.deadline });
  const mounted = useIsMounted();
  const [held, setHeld] = useState<MockPaceVerdict | null>(null);

  const essays = (current?.questions ?? []).filter((question) => question.format === "essay");
  const answeredEssays = counts.essays - counts.blankEssays;

  const now = current ? new Date(current.deadline).getTime() - left : 0;

  const essayMs = essays.map((essay) =>
    timeOnQuestionMs({
      durationMs: runner.drafts[essay.itemId]?.durationMs ?? 0,
      itemId: essay.itemId,
      now,
      shown: runner.shown,
    }),
  );

  const reading =
    mounted && current?.pace && left > 0 && !runner.moves.reviewing
      ? readMockPace({
          answered: counts.answered,
          answeredQuestions: counts.answered - answeredEssays,
          elapsedMs: now - new Date(current.pace.startedAt).getTime(),
          essayMs,
          leftMs: left,
          pace: current.pace,
          previous: held,
          total: counts.total,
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

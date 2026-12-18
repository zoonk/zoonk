"use client";

import {
  type MistakePatternView,
  mistakePatternPracticeInputSchema,
} from "@zoonk/core/language/patterns/pattern-contract";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type MissionMomentView } from "@zoonk/core/sessions/completion-contract";
import { type ProgressCelebration } from "@zoonk/core/sessions/progress-celebration";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useMemo, useState, useTransition } from "react";
import { type TaskSegment } from "../../_components/task-header";
import { deviceStorage } from "../../_utils/device-storage";
import { useDeviceSubmission } from "../../_utils/use-device-submission";

const pendingDrill = mistakePatternPracticeInputSchema.omit({ timeZone: true });

export type PatternPracticeResult = ProgressCelebration & {
  brainPower: number;
  correct: number;
  missionMoment?: MissionMomentView | null;
  onboardingMissions?: OnboardingMissionsView | null;
  total: number;
};

export type PatternDrillAnswers = { answers: string[]; requestId: string };

type DrillStep =
  | { kind: "intro" }
  | { index: number; kind: "question" }
  | { kind: "result"; result: PatternPracticeResult };

export function usePatternDrill({
  drill,
  patternId,
  practice,
}: {
  drill: MistakePatternView["drill"];
  patternId: string;
  practice: (drill: PatternDrillAnswers) => Promise<PatternPracticeResult | null>;
}) {
  // One id for this drill, sent again by "Try again", so a retry after a lost response counts once.
  const key = `pattern.unsent.${patternId}`;
  const freshId = useMemo(() => crypto.randomUUID(), []);
  const [current, setCurrent] = useState<DrillStep>({ kind: "intro" });
  const [given, setGiven] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [failedSaves, setFailedSaves] = useState(0);
  const [isSaving, startSaving] = useTransition();
  const storedSubmission = useDeviceSubmission(key);

  const pending =
    current.kind === "intro" ? pendingDrill.safeParse(storedSubmission).data : undefined;

  const resumed =
    pending &&
    drill.length > 0 &&
    pending.answers.length === drill.length &&
    pending.answers.every((answer, index) => drill[index]?.options.includes(answer))
      ? pending
      : undefined;

  const step: DrillStep = resumed ? { index: drill.length - 1, kind: "question" } : current;
  const answers = resumed?.answers ?? given;
  const requestId = resumed?.requestId ?? freshId;
  const failures = resumed ? failedSaves + 1 : failedSaves;

  const index = step.kind === "question" ? step.index : 0;
  const question = step.kind === "question" ? drill[step.index] : undefined;
  const answer = answers[index] ?? null;

  const save = (finished: string[]) =>
    startSaving(async () => {
      const submission = { answers: finished, requestId };
      const stored = JSON.stringify(submission);
      deviceStorage.set(key, stored);
      const result = await untilNavigation(practice(submission)).catch(() => null);

      if (result === LEFT) {
        return;
      }

      setFailedSaves((count) => (result ? 0 : count + 1));

      if (result) {
        if (deviceStorage.get(key) === stored) {
          deviceStorage.remove(key);
        }

        setCurrent({ kind: "result", result });
      }
    });

  const segments = drill.map((item, position): TaskSegment => {
    const checked = answers[position];

    if (checked === undefined) {
      return position === index ? "current" : "ahead";
    }

    return checked.trim() === item.answer.trim() ? "right" : "wrong";
  });

  return {
    answer,
    check: () => {
      if (step.kind === "question" && answer === null && picked !== null) {
        setGiven([...answers.slice(0, index), picked]);
      }
    },
    /** The answers as this question's check left them, new for each check; null before it. */
    checked: answer === null ? null : answers,
    failures,
    index,
    isCorrect: answer === null ? null : segments[index] === "right",
    isSaving,
    next: () => {
      setPicked(null);

      if (index + 1 < drill.length) {
        setCurrent({ index: index + 1, kind: "question" });
        return;
      }

      save(answers);
    },
    pick: (option: string | null) => {
      if (step.kind === "question" && answer === null) {
        setPicked(option);
      }
    },
    picked: answer ?? picked,
    question,
    retry: () => save(answers),
    segments,
    start: () => {
      setGiven([]);
      setPicked(null);
      setCurrent({ index: 0, kind: "question" });
    },
    step,
  };
}

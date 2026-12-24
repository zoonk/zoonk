"use client";
import {
  type ActivityHintWorkInput,
  activityHintSchema,
} from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { timedSlowDown } from "@zoonk/learn/_components/help-limit-notice";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { z } from "zod";
import { useGuidedStep } from "../../guide/guided-lesson-screen";
import { useLessonPlayer, useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type ActivityHintOutcome } from "../../lesson/lesson-player-types";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { initialHints, nextHints } from "./hint-ladder";
import { HintButton, HintNote } from "./hint-surface";
import { useHintOffer } from "./use-hint-offer";

const ladderSchema = z.object({
  failed: z.boolean(),
  hint: activityHintSchema.nullable(),
  previous: z.string().optional(),
  solution: z.boolean(),
  written: z.int().nonnegative(),
});

type Problem = Exclude<ActivityHintOutcome, { status: "hinted" | "alreadyAsked" }>;

type Sandbox = ActivityRendererProps<"codeRunner" | "sqlPlayground">;

/** What the screen lets a stuck learner ask for: a hint, or only the solution. */
function useHelp(phase: Sandbox["phase"]) {
  const { adapters } = useLessonPlayerConfig();
  const { screen } = useLessonPlayer();
  const { step } = screen;
  // A turn that hands the tool over asks nothing, so there's nothing to hint at.
  const isAsked = useGuidedStep() === null && phase !== "explore";
  const isPractice = step?.kind === "activity" && step.content.practice !== undefined;

  return {
    hint: isAsked && !screen.quickCheck && !screen.practicingAgain ? adapters.hint : undefined,
    offersSolution: isAsked && isPractice && step.offersSolution,
    stepId: step?.id,
  };
}

export function useSandboxHints({
  answer,
  phase,
  onAnswerChange,
  template,
  isRunning,
  work,
  authored = null,
}: Pick<Sandbox, "answer" | "phase" | "onAnswerChange"> & {
  template: "codeRunner" | "sqlPlayground";
  isRunning: boolean;
  work: () => ActivityHintWorkInput;
  authored?: string | null;
}) {
  const { lesson, track } = useLessonPlayerConfig();
  const { actions, state } = useLessonPlayer();
  const { hint: requestHint, offersSolution, stepId } = useHelp(phase);
  const checked = phase === "checked";
  const reveal = answer?.kind === "revealed";
  const check = useCheckWhenAnswered(reveal);
  const [ladder, setLadder] = usePracticeState("ladder", ladderSchema, initialHints);
  const { previous, hint, written } = ladder;
  const solution = ladder.solution || !requestHint;
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(false);
  const pending = useRef<{ stale: boolean } | null>(null);
  const [asked, setAsked] = useState(false);

  const { offered, finish } = useHintOffer({
    enabled: requestHint !== undefined && !checked && !asked,
    isRunning,
  });

  const properties = { lesson_id: lesson.id, template };
  const matched = stepId && state.results[stepId]?.isCorrect;
  const tracked = useRef(false);

  useLayoutEffect(() => {
    if (checked) {
      return;
    }

    return () => {
      pending.current = null;
      setLoading(false);
    };
  }, [checked]);

  useEffect(() => {
    if (checked && matched && previous && !tracked.current) {
      tracked.current = true;

      track({
        name: "Activity Matched After Hint",
        properties: { lesson_id: lesson.id, template },
      });
    }
  }, [checked, matched, previous, lesson.id, template, track]);

  function change(target: "edit" | "run") {
    if (pending.current) {
      pending.current.stale = true;
    }

    setProblem(null);

    if (target === "edit" && hint) {
      setLadder({ ...ladder, hint: null });
    }
  }

  function showSolution() {
    track({ name: "Activity Solution Shown", properties });
    onAnswerChange({ kind: "revealed" });
    check();
  }

  async function ask() {
    if (!requestHint || !stepId || pending.current) {
      return;
    }

    const requestId = crypto.randomUUID();
    const request = { stale: false };
    pending.current = request;
    setLoading(true);

    const numbered = { ...properties, hint_number: written + 1 };
    track({ name: "Activity Hint Asked", properties: numbered });

    const result = await requestHint({
      previousHint: previous,
      requestId,
      stepId,
      work: work(),
    }).catch(() => ({ status: "failed" as const }));

    if (pending.current !== request) {
      return;
    }

    pending.current = null;
    setLoading(false);

    const next = nextHints({ result, stale: request.stale, state: ladder });

    if (result.status === "alreadyAsked") {
      return;
    }

    setAsked(true);
    setLadder(next);
    setProblem(null);

    if (result.status === "hinted") {
      if (!request.stale) {
        actions.hintShown(stepId);
        track({ name: "Activity Hint Shown", properties: numbered });
      }
    } else if (result.status !== "failed") {
      setProblem(timedSlowDown(result));
    } else if (!next.solution) {
      setProblem(result);
    }
  }

  const action = (requestHint ?? offersSolution) && (
    <HintButton
      disabled={checked || isRunning || loading}
      loading={loading}
      offer={offered}
      solution={solution}
      onClick={solution ? showSolution : () => void ask()}
    />
  );

  return {
    available: Boolean(action),
    change,
    finish,
    focus: checked ? null : (hint?.focus ?? null),
    note: (
      <HintNote action={action} checked={checked} hint={hint?.text ?? authored} problem={problem} />
    ),
  };
}

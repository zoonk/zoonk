"use client";
import {
  type ActivityHintWorkInput,
  activityHintSchema,
} from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { timedSlowDown } from "@zoonk/learn/_components/help-limit-notice";
import { use, useEffect, useLayoutEffect, useRef, useState } from "react";
import { z } from "zod";
import { useLessonPlayer, useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type ActivityHintOutcome } from "../../lesson/lesson-player-types";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { initialHints, nextHints } from "./hint-ladder";
import { HintButton, HintNote } from "./hint-surface";
import { PracticeHintsContext } from "./practice-hints";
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
  const practice = use(PracticeHintsContext);
  const { adapters, lesson, track } = useLessonPlayerConfig();
  const { actions, screen, state } = useLessonPlayer();
  const stepId = screen.step?.id;
  const enabled = Boolean(adapters.hint && stepId && !screen.quickCheck && phase !== "explore");
  const checked = phase === "checked";
  const reveal = answer?.kind === "revealed";
  const check = useCheckWhenAnswered(reveal);
  const [ladder, setLadder] = usePracticeState("ladder", ladderSchema, initialHints);
  const { previous, hint, solution, written } = ladder;
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(false);
  const pending = useRef<{ stale: boolean } | null>(null);
  const [asked, setAsked] = useState(false);

  const { offered, finish } = useHintOffer({
    enabled: !practice && enabled && !checked && !asked,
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

  async function ask() {
    if (!adapters.hint || !stepId || pending.current || checked) {
      return;
    }

    if (solution) {
      track({ name: "Activity Solution Shown", properties });
      onAnswerChange({ kind: "revealed" });
      check();
      return;
    }

    const requestId = crypto.randomUUID();
    const request = { stale: false };
    pending.current = request;
    setLoading(true);

    const numbered = { ...properties, hint_number: written + 1 };
    track({ name: "Activity Hint Asked", properties: numbered });

    const result = await adapters
      .hint({ previousHint: previous, requestId, stepId, work: work() })
      .catch(() => ({ status: "failed" as const }));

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

  function button() {
    if (practice && !practice.personal) {
      return practice.button;
    }

    return enabled ? (
      <HintButton
        practice={Boolean(practice)}
        disabled={checked || isRunning || loading}
        loading={loading}
        offer={offered}
        solution={solution}
        onClick={() => void ask()}
      />
    ) : null;
  }

  function controls() {
    const action = button();
    const text = hint?.text ?? practice?.hint ?? authored;
    const pinned = practice && text && !problem && !checked;

    return {
      button: pinned ? null : action,
      note: (
        <HintNote
          action={pinned ? action : null}
          practice={Boolean(practice)}
          checked={checked}
          held={asked || loading}
          hint={text}
          problem={problem}
        />
      ),
    };
  }

  return {
    ...controls(),
    change,
    finish: (run: Parameters<typeof finish>[0]) => {
      if (practice) {
        practice.failed();
      } else {
        finish(run);
      }
    },

    focus: checked ? null : (hint?.focus ?? null),
  };
}

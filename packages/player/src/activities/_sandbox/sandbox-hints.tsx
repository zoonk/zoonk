"use client";

import { type ActivityHintWorkInput } from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { timedSlowDown, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Code, Lightbulb } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LessonHelpLimitNotice } from "../../lesson/_components/help-limit-notice";
import { LESSON_CONTENT_ID } from "../../lesson/_utils/lesson-focus";
import { useLessonPlayer, useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type ActivityHintOutcome } from "../../lesson/lesson-player-types";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { ActivityHintRow } from "../_components/activity-hint";
import { type ActivityRendererProps } from "../activity-renderer";
import { initialHints, nextHints } from "./hint-ladder";
import { useHintOffer } from "./use-hint-offer";

type Problem = Exclude<ActivityHintOutcome, { status: "hinted" | "alreadyAsked" }>;

function showHint(row: HTMLElement) {
  const scroller = row.closest(`#${LESSON_CONTENT_ID}`);
  const step = row.closest('[data-slot="activity-step"]')?.firstElementChild;

  if (!scroller || !step) {
    return;
  }

  const view = scroller.getBoundingClientRect();
  const bar = scroller.querySelector('[data-slot="bottom-bar"]');
  const bottom = bar?.getBoundingClientRect().top ?? view.bottom;
  const needed = row.getBoundingClientRect().bottom - bottom;
  const room = step.getBoundingClientRect().top - view.top;

  if (needed > 0 && room > 0) {
    scroller.scrollBy({ top: Math.min(needed, room) });
  }
}

function HintNote({
  checked,
  held,
  hint,
  problem,
}: {
  checked: boolean;
  held: boolean;
  hint: string | null;
  problem: Problem | null;
}) {
  const t = useExtracted();
  const row = useRef<HTMLDivElement>(null);
  const failed = problem?.status === "failed";
  const limit = useLiveLimit(failed ? null : problem);

  useEffect(() => {
    if (!checked && (hint || problem) && row.current) {
      row.current.style.minHeight = `${row.current.getBoundingClientRect().height}px`;
      showHint(row.current);
    }
  }, [checked, hint, problem]);

  if (!held && !hint && !failed && !limit) {
    return null;
  }

  return (
    <div ref={row} className={cn("min-h-10", checked && "invisible")} role="status">
      {limit && <LessonHelpLimitNotice limit={limit} />}
      {failed && (
        <p className="text-muted-foreground text-sm">
          {t("We couldn’t get a hint. Try again in a moment.")}
        </p>
      )}
      {!problem && hint && (
        <ActivityHintRow>
          <LessonRichText text={hint} />
        </ActivityHintRow>
      )}
    </div>
  );
}

function HintButton({
  disabled,
  loading,
  offer,
  onClick,
  solution,
}: {
  disabled: boolean;
  loading: boolean;
  offer: boolean;
  onClick: () => void;
  solution: boolean;
}) {
  const t = useExtracted();

  return (
    <Button
      className="relative flex-1 text-start"
      busy={loading}
      disabled={disabled}
      icon={solution ? <Code aria-hidden="true" /> : <Lightbulb aria-hidden="true" />}
      onClick={onClick}
      size="lg"
      variant="outline"
    >
      <span className="grid *:col-start-1 *:row-start-1">
        <span className={cn(solution && "invisible")}>{t("Hint")}</span>
        <span className={cn(!solution && "invisible")}>{t("Solution")}</span>
      </span>
      {offer && (
        <span
          aria-hidden="true"
          className="bg-selected absolute top-1 right-1 size-2 rounded-full"
          data-slot="hint-offer"
        />
      )}
    </Button>
  );
}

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
  const { adapters, lesson, track } = useLessonPlayerConfig();
  const { actions, screen, state } = useLessonPlayer();
  const stepId = screen.step?.id;
  const enabled = Boolean(adapters.hint && stepId && !screen.quickCheck && phase !== "explore");
  const checked = phase === "checked";
  const reveal = answer?.kind === "revealed";
  const check = useCheckWhenAnswered(reveal);
  const [ladder, setLadder] = useState(initialHints);
  const { previous, hint, solution, written } = ladder;
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(false);
  const pending = useRef<{ stale: boolean } | null>(null);
  const [asked, setAsked] = useState(false);
  const { offered, finish } = useHintOffer({ enabled: enabled && !checked && !asked, isRunning });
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
    } else if (hint?.focus?.kind === "outputRow") {
      setLadder({ ...ladder, hint: { ...hint, focus: null } });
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

  return {
    button: enabled ? (
      <HintButton
        disabled={checked || isRunning || loading}
        loading={loading}
        offer={offered}
        solution={solution}
        onClick={() => void ask()}
      />
    ) : null,
    change,
    finish,
    focus: checked ? null : (hint?.focus ?? null),
    note: (
      <HintNote
        checked={checked}
        held={asked || loading}
        hint={hint?.text ?? authored}
        problem={problem}
      />
    ),
  };
}

"use client";

import {
  type ActivityHint,
  type ActivityHintWorkInput,
} from "@zoonk/core/library/activities/hints/activity-hint-contract";
import { timedSlowDown, useLiveLimit } from "@zoonk/learn/_components/help-limit-notice";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { Code, Lightbulb } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { LessonHelpLimitNotice } from "../../lesson/_components/help-limit-notice";
import { useLessonPlayer, useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type ActivityHintOutcome } from "../../lesson/lesson-player-types";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { ActivityHintRow } from "../_components/activity-hint";
import { type ActivityRendererProps } from "../activity-renderer";
import { useHintOffer } from "./use-hint-offer";

type Problem = Exclude<ActivityHintOutcome, { status: "hinted" }>;

function HintNote({
  checked,
  hint,
  problem,
  loading,
}: {
  checked: boolean;
  hint: string | null;
  problem: Problem | null;
  loading: boolean;
}) {
  const t = useExtracted();
  const row = useRef<HTMLDivElement>(null);
  const failed = problem?.status === "failed" || problem?.status === "alreadyAsked";
  const limit = useLiveLimit(failed ? null : problem);

  useEffect(() => {
    if (!checked && (hint || problem)) {
      row.current?.scrollIntoView({ block: "nearest" });
    }
  }, [checked, hint, problem]);

  if (!hint && !loading && !failed && !limit) {
    return null;
  }

  return (
    <div ref={row} className={cn("min-h-10 scroll-mb-24", checked && "invisible")} role="status">
      {limit && <LessonHelpLimitNotice limit={limit} />}
      {failed && (
        <p className="text-muted-foreground text-sm">
          {t("We couldn’t get a hint. Try again in a moment.")}
        </p>
      )}
      {!problem && <ActivityHintRow>{hint && <LessonRichText text={hint} />}</ActivityHintRow>}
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
      className="relative flex-1"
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
type Focus = ActivityHint["focus"];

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
  const { screen, state } = useLessonPlayer();
  const stepId = screen.step?.id;
  const enabled = Boolean(adapters.hint && stepId && !screen.quickCheck && phase !== "explore");
  const checked = phase === "checked";
  const reveal = answer?.kind === "revealed";
  const check = useCheckWhenAnswered(reveal);
  const [previous, setPrevious] = useState<string>();
  const [focus, setFocus] = useState<Focus>(null);
  const [solution, setSolution] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loading, setLoading] = useState(false);
  const pending = useRef<{ stale: boolean } | null>(null);
  const written = useRef(0);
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

  function change(target: NonNullable<Focus>["kind"] | "reset" | null, index?: number) {
    if (pending.current) {
      pending.current.stale = true;
    }

    setProblem(null);

    if (target === "reset" || (focus?.kind === target && (!index || focus.index === index))) {
      setFocus(null);
    }
  }

  function editInput(input: readonly string[], text: string) {
    const index = focus?.kind === "input" ? focus.index - 1 : 0;
    change(text.split("\n")[index] === input[index] ? null : "input");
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
    setProblem(null);
    setAsked(true);

    const numbered = { ...properties, hint_number: written.current + 1 };
    track({ name: "Activity Hint Asked", properties: numbered });

    const result = await adapters
      .hint({ previousHint: previous, requestId, stepId, work: work() })
      .catch(() => ({ status: "failed" as const }));

    if (pending.current !== request) {
      return;
    }

    pending.current = null;
    setLoading(false);

    if (result.status === "hinted") {
      written.current += 1;
      setSolution(written.current === 2);

      if (request.stale) {
        return;
      }

      track({ name: "Activity Hint Shown", properties: numbered });
      setPrevious(result.text);
      setFocus(result.focus);
    } else {
      setProblem(
        result.status === "failed" || result.status === "alreadyAsked"
          ? result
          : timedSlowDown(result),
      );

      setSolution(result.status !== "alreadyAsked");
    }
  }

  return {
    button: enabled ? (
      <HintButton
        disabled={checked || isRunning || loading}
        loading={loading}
        offer={offered && !asked && !checked}
        solution={solution}
        onClick={() => void ask()}
      />
    ) : null,
    change,
    editInput,
    finish,
    focus: checked ? null : focus,
    note: (
      <HintNote checked={checked} hint={previous ?? authored} loading={loading} problem={problem} />
    ),
  };
}

"use client";

import { Button } from "@zoonk/ui/components/button";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PracticeHintsContext, usePracticeHints } from "../../activities/_sandbox/practice-hints";
import { PracticeWorkContext } from "../../activities/_utils/use-practice-state";
import { activityRenderers } from "../../activities/activity-registry";
import { type ActivityStepProps } from "../../activities/activity-renderer";
import { ActivityStep } from "../../activities/activity-step";
import { LessonBody, LessonContext } from "../_components/lesson-step-text";
import { exerciseDraft } from "../_utils/lesson-place";
import { useLessonPlayer } from "../lesson-player-context";

type Props = ActivityStepProps & { stepId: string };

function Debrief({
  content,
  stepId,
  feedback,
}: Props & { feedback?: (explanation: React.ReactNode) => React.ReactNode }) {
  const t = useExtracted();
  const { actions, screen, state } = useLessonPlayer();
  const { check } = content;

  const result = state.results[stepId];

  const explanation =
    check.kind === "choice"
      ? check.options.find((option) => option.isCorrect)?.reason
      : check.explanation;

  const body =
    explanation && (!result?.checked || result.feedback !== explanation) ? (
      <LessonBody>{explanation}</LessonBody>
    ) : null;

  return (
    <>
      {feedback ? feedback(body) : body}
      {!screen.notebook && !result?.checked && (
        <Button
          className="text-muted-foreground self-start"
          variant="ghost"
          size="sm"
          icon={<RotateCcwIcon />}
          onClick={actions.tryAgain}
        >
          {t("Try again")}
        </Button>
      )}
    </>
  );
}

function practiceTitle(content: Props["content"], fallback: Props["title"]) {
  return content.check.kind === "numeric" &&
    activityRenderers[content.template].numericQuestionAsTitle(content)
    ? content.check.question
    : fallback;
}

export function PracticeView(props: Props) {
  const t = useExtracted();
  const { actions, screen, state } = useLessonPlayer();
  const { answer, content, stepId, phase } = props;
  const renderer = activityRenderers[content.template];
  const practice = renderer.usePractice(content);

  const hints = usePracticeHints({
    answer,
    content,
    distance: practice.distance,
    locked: Boolean(props.isLocked),
    stepId,
  });

  const checked = phase === "checked";
  const solution = checked && answer?.kind === "revealed";

  const readings = checked ? state.results[stepId]?.readings : undefined;
  const result = checked ? practice.result(readings) : undefined;

  const after = checked ? (
    <Debrief {...props} feedback={result?.feedback} />
  ) : (
    !renderer.sandbox && (
      <>
        {hints.note}
        {hints.button}
      </>
    )
  );

  const work = checked
    ? null
    : {
        edit: (key: string, value: string) => actions.editPractice?.(stepId, key, value),
        work: exerciseDraft(state, stepId)?.work,
      };

  return (
    <PracticeWorkContext value={work}>
      <PracticeHintsContext value={checked ? null : hints}>
        <ActivityStep
          {...props}
          isLocked={props.isLocked || state.phase === "checking"}
          readings={readings}
          restored={screen.notebook && checked && renderer.restoreOnServer}
          title={solution ? t("Solution") : practiceTitle(content, result?.title)}
          before={
            screen.notebook &&
            !checked && <LessonContext>{content.practice?.bridge.text}</LessonContext>
          }
          after={after}
        />
      </PracticeHintsContext>
    </PracticeWorkContext>
  );
}

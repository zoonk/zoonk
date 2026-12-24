"use client";

import { useExtracted } from "next-intl";
import { PracticeWorkContext } from "../../activities/_utils/use-practice-state";
import { activityRenderers } from "../../activities/activity-registry";
import { type ActivityStepProps } from "../../activities/activity-renderer";
import { ActivityStep } from "../../activities/activity-step";
import { LessonBody, LessonContext } from "../_components/lesson-step-text";
import { ShowSolution, useShowSolution } from "../_components/show-solution";
import { exerciseDraft } from "../_utils/lesson-place";
import { useLessonPlayer } from "../lesson-player-context";

type Props = ActivityStepProps & { stepId: string };

function Debrief({
  content,
  stepId,
  feedback,
}: Props & { feedback?: (explanation: React.ReactNode) => React.ReactNode }) {
  const { state } = useLessonPlayer();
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

  return feedback ? feedback(body) : body;
}

function usePracticeTitle({ answer, content, phase }: Props, fallback: Props["title"]) {
  const t = useExtracted();

  if (phase === "checked" && answer?.kind === "revealed") {
    return t("Solution");
  }

  return content.check.kind === "numeric" &&
    activityRenderers[content.template].numericQuestionAsTitle(content)
    ? content.check.question
    : fallback;
}

function usePracticeWork(stepId: string, checked: boolean) {
  const { actions, state } = useLessonPlayer();

  return checked
    ? null
    : {
        edit: (key: string, value: string) => actions.editPractice?.(stepId, key, value),
        work: exerciseDraft(state, stepId)?.work,
      };
}

export function PracticeView(props: Props) {
  const { screen, state } = useLessonPlayer();
  const { content, stepId, phase } = props;
  const renderer = activityRenderers[content.template];
  const readResult = renderer.usePracticeResult(content);
  const showSolution = useShowSolution(stepId);
  const checked = phase === "checked";
  const grade = checked ? state.results[stepId] : undefined;
  const showsDebrief = Boolean(grade && (!screen.notebook || !grade.checked));

  const readings = grade?.readings;
  const result = showsDebrief ? readResult(readings) : undefined;

  const after = showsDebrief ? (
    <Debrief {...props} feedback={result?.feedback} />
  ) : (
    !checked &&
    !renderer.sandbox && (
      <ShowSolution disabled={Boolean(props.isLocked)} onShow={showSolution} stepId={stepId} />
    )
  );

  const work = usePracticeWork(stepId, checked);
  const title = usePracticeTitle(props, result?.title);

  return (
    <PracticeWorkContext value={work}>
      <ActivityStep
        {...props}
        isLocked={props.isLocked || state.phase === "checking"}
        readings={readings}
        showsDebrief={showsDebrief}
        restored={screen.notebook && checked && renderer.restoreOnServer}
        title={title}
        before={
          screen.notebook &&
          !showsDebrief && <LessonContext>{content.practice?.bridge.text}</LessonContext>
        }
        after={after}
      />
    </PracticeWorkContext>
  );
}

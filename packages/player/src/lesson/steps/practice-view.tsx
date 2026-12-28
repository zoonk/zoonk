"use client";

import { useExtracted } from "next-intl";
import { HintNote } from "../../activities/_sandbox/hint-surface";
import { PracticeHintsContext, usePracticeHints } from "../../activities/_sandbox/practice-hints";
import { getProblem } from "../../activities/_utils/hands-on-tools";
import { PracticeWorkContext } from "../../activities/_utils/use-practice-state";
import { activityRenderers } from "../../activities/activity-registry";
import { type ActivityStepProps } from "../../activities/activity-renderer";
import { ActivityStep } from "../../activities/activity-step";
import { LessonBody, LessonContext } from "../_components/lesson-step-text";
import { exerciseDraft } from "../_utils/lesson-place";
import { TryResult } from "../feedback/try-result";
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

/** Why the option they tried isn't it, or the next thing to look at. */
function getMissLine(content: Props["content"], answer: Props["answer"]) {
  const { check, practice } = content;

  const tried =
    check.kind === "choice" && answer?.kind === "choice"
      ? check.options.find(({ id }) => id === answer.optionId)
      : null;

  return tried?.reason ?? practice?.hints.at(-1)?.text;
}

function usePracticeTitle({ answer, phase }: Props, fallback: Props["title"]) {
  const t = useExtracted();

  if (phase === "checked" && answer?.kind === "revealed") {
    return t("Solution");
  }

  return fallback;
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

/** Whether the try on this screen just didn't work. */
function useMissed(stepId: string): boolean {
  const { screen, state } = useLessonPlayer();
  return screen.step?.id === stepId && state.missedTry !== null;
}

/** The notebook brings a practice back days later, so it tells its problem again. */
function PracticeProblem({ content }: Pick<Props, "content">) {
  const { state } = useLessonPlayer();

  return (
    <LessonContext>
      {getProblem(content, state.steps) ?? content.practice?.bridge.text}
    </LessonContext>
  );
}

export function PracticeView(props: Props) {
  const { screen, state } = useLessonPlayer();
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
  const grade = checked ? state.results[stepId] : undefined;
  const showsDebrief = Boolean(grade && (!screen.notebook || !grade.checked));

  const readings = grade?.readings;
  const result = showsDebrief ? practice.result(readings) : undefined;

  const help = !checked && !renderer.sandbox && hints.isStuck && (
    <HintNote practice action={hints.button} checked={false} hint={hints.hint} problem={null} />
  );

  const after = showsDebrief ? <Debrief {...props} feedback={result?.feedback} /> : help;

  const missed = useMissed(stepId);
  const work = usePracticeWork(stepId, checked);
  const title = usePracticeTitle(props, result?.title);

  return (
    <PracticeWorkContext value={work}>
      <PracticeHintsContext value={checked ? null : hints}>
        <ActivityStep
          {...props}
          isLocked={props.isLocked || state.phase === "checking"}
          readings={readings}
          showsDebrief={showsDebrief}
          restored={screen.notebook && checked && renderer.restoreOnServer}
          missed={missed}
          title={title}
          before={
            screen.notebook && !showsDebrief ? <PracticeProblem content={content} /> : undefined
          }
          after={after}
        />
        {missed && !renderer.saysMiss && <TryResult line={getMissLine(content, answer)} />}
      </PracticeHintsContext>
    </PracticeWorkContext>
  );
}

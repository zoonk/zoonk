"use client";

import { getActivityTemplate } from "@zoonk/core/library/activities/activity-templates";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { Button } from "@zoonk/ui/components/button";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useLayoutEffect } from "react";
import { PracticeHintsContext, usePracticeHints } from "../../activities/_sandbox/practice-hints";
import { PracticeWorkContext } from "../../activities/_utils/use-practice-state";
import { activityRenderers } from "../../activities/activity-registry";
import { type ActivityStepProps } from "../../activities/activity-renderer";
import { ActivityStep } from "../../activities/activity-step";
import { BrowserCanvas, CanvasBoundary } from "../../activities/browser-canvas";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { LessonBody, LessonContext, LessonQuestion } from "../_components/lesson-step-text";
import { LESSON_CONTENT_ID } from "../_utils/lesson-focus";
import { exerciseDraft } from "../_utils/lesson-place";
import { useLessonPlayer } from "../lesson-player-context";

type Props = ActivityStepProps & { stepId: string };

function PracticeBridge({ content }: { content: Props["content"] }) {
  const t = useExtracted();
  const labelId = useId();
  const bridge = content.practice?.bridge;

  if (!bridge) {
    return null;
  }

  return (
    <InteractiveStepLayout>
      <div className="flex flex-col gap-2">
        <Eyebrow>{t("In practice")}</Eyebrow>
        <LessonQuestion id={labelId}>{bridge.title}</LessonQuestion>
      </div>
      <LessonBody>{bridge.text}</LessonBody>
      {getActivityTemplate(content.template)?.preview(content.fields) && (
        <CanvasBoundary>
          <BrowserCanvas
            preview
            labelId={labelId}
            answer={null}
            expected={null}
            content={content}
            phase="answering"
            onAnswerChange={() => null}
          />
        </CanvasBoundary>
      )}
    </InteractiveStepLayout>
  );
}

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

function practiceTitle({ template, fields, check }: Props["content"], title: Props["title"]) {
  if (
    template === "formulaModel" &&
    check.kind === "numeric" &&
    fields.variables.some(({ control }) => control === "answer")
  ) {
    return check.question;
  }

  return title;
}

function PracticeTask(props: Props) {
  const t = useExtracted();
  const { actions, screen, state } = useLessonPlayer();
  const { answer, content, stepId, phase } = props;
  const hints = usePracticeHints({ answer, content, locked: Boolean(props.isLocked), stepId });
  const renderer = activityRenderers[content.template];
  const checked = phase === "checked";
  const solution = checked && answer?.kind === "revealed";

  const result = checked ? renderer.result(content, state.results[stepId]?.readings) : undefined;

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

  const work =
    checked || screen.practicingAgain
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

export function PracticeView(props: Props) {
  const { screen } = useLessonPlayer();
  const view = screen.step?.id === props.stepId ? screen.practice?.view : null;

  useLayoutEffect(() => {
    if (view) {
      document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTo({ top: 0 });
    }
  }, [view]);

  if (view === "bridge") {
    return <PracticeBridge content={props.content} />;
  }

  return <PracticeTask {...props} key={screen.practicingAgain ? props.phase : "original"} />;
}

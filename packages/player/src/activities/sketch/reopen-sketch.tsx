"use client";
import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityReadings } from "@zoonk/core/library/activities/activity-readings";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { QuestionSecondAction } from "@zoonk/learn/_components/question-actions";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useId, useRef, useState } from "react";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { LessonBody, LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { LESSON_PRIMARY_ID, pressKeepingFocus } from "../../lesson/_utils/lesson-focus";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type PlayableLibraryStep } from "../../lesson/lesson-player-types";
import { LessonStepActions, PracticeActionBar } from "../../lesson/lesson-step-actions";
import { practiceReady } from "../_utils/practice-controls";
import { OpenPractice } from "../speak/speak-panes";
import { SketchCanvas } from "./sketch-activity";
import { SketchPhotoAction } from "./sketch-photo-action";

function SketchHints({
  content,
  hint,
  next,
}: {
  content: ActivityContentFor<"sketch">;
  hint: number;
  next: () => void;
}) {
  const t = useExtracted();
  const hints = content.practice?.hints ?? [];

  return (
    <>
      {hint < hints.length && (
        <Button variant="ghost" onClick={next}>
          {t("Hint")}
        </Button>
      )}
      {hint > 0 && <LessonBody>{hints[hint - 1]?.text ?? ""}</LessonBody>}
    </>
  );
}

function canSubmit(content: ActivityContentFor<"sketch">, answer: ActivityAnswer | null) {
  return Boolean(answer && practiceReady(content, answer));
}

export function ReopenSketch({
  step,
  content,
  runId,
  dismiss,
}: {
  step: PlayableLibraryStep;
  content: ActivityContentFor<"sketch">;
  runId: string;
  dismiss: () => void;
}) {
  const { adapters } = useLessonPlayerConfig();
  const t = useExtracted();
  const id = useId();
  const [answer, setAnswer] = useState<ActivityAnswer | null>(null);
  const [readings, setReadings] = useState<ActivityReadings>();
  const [retry, setRetry] = useState(false);
  const [hint, setHint] = useState(0);
  const [view, setView] = useState<"return" | "drawing" | "busy" | "error" | "result">("return");
  const attemptId = useRef<string>(null);
  const returning = view === "return";
  const busy = view === "busy";
  const result = view === "result";
  const submitLabel = result ? t("Continue") : t("See result");

  async function press() {
    if (returning) {
      setView("drawing");
      return;
    }

    if (result) {
      dismiss();
      return;
    }

    if (!answer || busy) {
      return;
    }

    setView("busy");

    const outcome = await adapters
      .checkStep({
        answer: { answer, kind: "activity" },
        attemptId: (attemptId.current ??= crypto.randomUUID()),
        durationMs: 0,
        retryRound: retry ? 0 : undefined,
        runId,
        stepId: step.id,
        usedHelp: hint > 0,
      })
      .catch(() => null);

    if (outcome?.status === "checked" && outcome.result.readings?.kind === "sketch") {
      setReadings(outcome.result.readings);
      setView("result");
    } else if (outcome?.status === "checked" && outcome.result.practiceStatus === "deferred") {
      dismiss();
    } else {
      setView("error");
    }
  }

  return (
    <>
      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <InteractiveStepLayout>
          {returning ? (
            <OpenPractice content={content} unavailable={false} />
          ) : (
            <>
              <LessonQuestion id={id}>
                {result ? content.fields.comparison : content.prompt}
              </LessonQuestion>
              <div inert={busy}>
                <SketchCanvas
                  step={step}
                  labelId={id}
                  content={content}
                  phase={result ? "checked" : "answering"}
                  answer={answer}
                  readings={readings}
                  onAnswerChange={setAnswer}
                  expected={null}
                />
              </div>
              {result ? (
                <LessonBody>
                  {content.check.kind === "explore" ? content.check.explanation : ""}
                </LessonBody>
              ) : (
                <SketchHints content={content} hint={hint} next={() => setHint(hint + 1)} />
              )}
              {view === "error" && <p role="alert">{t("Something went wrong. Try again.")}</p>}
            </>
          )}
        </InteractiveStepLayout>
      </main>
      <PracticeActionBar content={content} readings={readings} onContinue={dismiss}>
        <LessonStepActions
          backEnabled={!busy}
          onBack={dismiss}
          secondary={
            result ? (
              <QuestionSecondAction
                onClick={() => {
                  setAnswer(null);
                  setReadings(undefined);
                  setRetry(true);
                  attemptId.current = null;
                  setView("drawing");
                }}
              >
                {t("Try again")}
              </QuestionSecondAction>
            ) : (
              <>
                {!returning && (
                  <SketchPhotoAction
                    stepId={step.id}
                    reopened={runId}
                    retry={retry}
                    remove={answer?.kind === "sketchPhoto"}
                    disabled={busy}
                    choose={setAnswer}
                    leave={dismiss}
                  />
                )}
                <QuestionSecondAction disabled={busy} onClick={dismiss}>
                  {returning ? t("Review lesson") : t("Not now")}
                </QuestionSecondAction>
              </>
            )
          }
        >
          <EnterButton
            busy={busy}
            disabled={!returning && !result && !canSubmit(content, answer)}
            enter={busy ? "off" : "bound"}
            id={LESSON_PRIMARY_ID}
            onClick={(event) => pressKeepingFocus(event, () => void press())}
          >
            <TaskActionLabel>{returning ? t("Open practice") : submitLabel}</TaskActionLabel>
          </EnterButton>
        </LessonStepActions>
      </PracticeActionBar>
    </>
  );
}

"use client";
import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  QuestionActions,
  QuestionBack,
  QuestionSecondAction,
} from "@zoonk/learn/_components/question-actions";
import { TaskActionBar } from "@zoonk/learn/_components/task-layout";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useId, useRef, useState } from "react";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { LessonBody, LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { useLessonPlayerConfig } from "../../lesson/lesson-player-context";
import { type PlayableLibraryStep } from "../../lesson/lesson-player-types";
import { practiceReady } from "../_utils/practice-controls";
import { OpenPractice } from "../speak/speak-panes";
import { SketchCanvas } from "./sketch-activity";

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
  const [hint, setHint] = useState(0);
  const [view, setView] = useState<"return" | "drawing" | "busy" | "error" | "result">("return");
  const attemptId = useRef<string>(null);
  const returning = view === "return";
  const busy = view === "busy";
  const result = view === "result";
  const submitLabel = result ? t("Continue") : t("See result");
  const hints = content.practice?.hints ?? [];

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
        runId,
        stepId: step.id,
        usedHelp: hint > 0,
      })
      .catch(() => null);

    if (outcome?.status === "checked" && outcome.result.readings?.kind === "sketch") {
      setAnswer(outcome.result.readings);
      setView("result");
    } else {
      setView("error");
    }
  }

  return (
    <>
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
                onAnswerChange={setAnswer}
                expected={null}
              />
            </div>
            {result ? (
              <LessonBody>
                {content.check.kind === "explore" ? content.check.explanation : ""}
              </LessonBody>
            ) : (
              <>
                {hint < hints.length && (
                  <Button variant="ghost" onClick={() => setHint(hint + 1)}>
                    {t("Hint")}
                  </Button>
                )}
                {hint > 0 && <LessonBody>{hints[hint - 1]?.text ?? ""}</LessonBody>}
              </>
            )}
            {view === "error" && <p role="alert">{t("Something went wrong. Try again.")}</p>}
          </>
        )}
      </InteractiveStepLayout>
      <TaskActionBar>
        <QuestionActions
          back={<QuestionBack disabled={busy} onClick={dismiss} />}
          secondary={
            !result && (
              <QuestionSecondAction disabled={busy} onClick={dismiss}>
                {returning ? t("Review lesson") : t("Not now")}
              </QuestionSecondAction>
            )
          }
        >
          <EnterButton
            busy={busy}
            disabled={!returning && !result && (!answer || !practiceReady(content, answer))}
            enter="bound"
            onClick={() => void press()}
          >
            {returning ? t("Open practice") : submitLabel}
          </EnterButton>
        </QuestionActions>
      </TaskActionBar>
    </>
  );
}

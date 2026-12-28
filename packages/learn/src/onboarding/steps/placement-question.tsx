"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { useEffect, useRef, useState } from "react";
import {
  QuestionActions,
  QuestionDontKnow,
  QuestionMainAction,
} from "../../_components/question-actions";
import { QuestionPages } from "../../_components/question-pages";
import { QuestionTitle } from "../../_components/question-title";
import { AnswersSaveError } from "../../_components/save-error";
import { questionFillsPage, questionHasSupport } from "../../_utils/fills-page";
import { useQuestionClock } from "../../_utils/use-activity-clock";
import { useScreenAtTop } from "../../_utils/use-screen-at-top";
import { getSentDurationMs } from "../../mistakes/drill/drill-types";
import { ItemSupport } from "../../questions/item-text";
import {
  QuestionInputs,
  drawsOwnTitle,
  toTestAnswer,
  toTestInputs,
} from "../../session/question-block/question-view";
import { type PlacementAnswer, type PlacementQuestion } from "../onboarding-actions";
import { OnboardingBottomBar, OnboardingColumn } from "../onboarding-frame";
import { OnboardingTestQuestion } from "../onboarding-host";

type PlacementControl = "confirm" | "dontKnow" | "stop";

type SecondAction = {
  label: React.ReactNode;
  /** Pressed in place of answering "I don't know yet". */
  onPress?: () => void;
};

function PlacementActions({
  canConfirm,
  failures,
  onRetry,
  onConfirm,
  onDontKnow,
  pending,
  pressed,
  second,
}: {
  canConfirm: boolean;
  failures: number;
  onRetry?: () => void;
  onConfirm: () => void;
  onDontKnow: () => void;
  pending: boolean;
  pressed: PlacementControl | null;
  second?: SecondAction;
}) {
  const busy = pending ? pressed : null;

  return (
    <OnboardingBottomBar
      note={failures > 0 && !pending && <AnswersSaveError failures={failures} onRetry={onRetry} />}
    >
      <QuestionActions>
        <QuestionDontKnow
          busy={busy === "dontKnow"}
          disabled={pending || Boolean(onRetry)}
          onPress={onDontKnow}
        >
          {second?.label}
        </QuestionDontKnow>
        <QuestionMainAction
          action="confirm"
          // A stop sent from the ways out has no button of its own on this screen.
          busy={busy === "confirm" || busy === "stop"}
          disabled={!canConfirm || pending || Boolean(onRetry)}
          onPress={onConfirm}
        />
      </QuestionActions>
    </OnboardingBottomBar>
  );
}

export function PlacementQuestionScreen({
  submission,
  onRetry,
  answered,
  canStop,
  failures,
  groups,
  media,
  onAnswer,
  onClose,
  onStop,
  pending,
  question,
  second,
  stopHint,
  subject,
  total,
  trueFalseLabels = "trueFalse",
}: {
  submission?: { answer: PlacementAnswer; durationMs: number } | { stop: number } | null;
  onRetry?: () => void;
  answered: number;
  /** Saves from this screen (answers and Stop) that failed in a row. */
  failures: number;
  groups?: readonly number[];
  media?: React.ReactNode;
  /** Whether stopping now uses the answers given; from the second question when the test doesn't say. */
  canStop?: boolean;
  onAnswer: (answer: PlacementAnswer, durationMs: number) => void;
  onClose?: () => void;
  onStop: () => void;
  pending: boolean;
  question: PlacementQuestion;
  second?: SecondAction;
  stopHint?: string;
  /** What the question tests: a skill, a chapter, a subject. */
  subject: string;
  total: number;
  trueFalseLabels?: TrueFalseLabels;
}) {
  const [value, setValue] = useState<PlacementAnswer | null>(null);
  const clock = useQuestionClock();
  // A saved answer opens the next question as a new screen (keyed by its item), so a send kept
  // here never saved.
  const [unsaved, setUnsaved] = useState<{ answer: PlacementAnswer; durationMs: number } | null>(
    null,
  );

  const [pressed, setPressed] = useState<PlacementControl | null>(null);
  const title = useRef<HTMLDivElement>(null);
  // The header's title, what the question tests, is the screen's `h1`.
  const titleProps = { heading: "h2", ref: title, tabIndex: -1 } as const;
  useScreenAtTop(question.itemId);

  // The control that sent the last answer is gone, so focus would fall to the page.
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);

  const sent = submission && "answer" in submission ? submission.answer : null;
  const submittedButton = sent && "dontKnow" in sent ? "dontKnow" : "confirm";
  const failedButton = sent ? submittedButton : "stop";
  const active = sent ?? value;
  const canConfirm = active !== null;
  const locked = pending || Boolean(onRetry);

  const send = (answer: PlacementAnswer, control: PlacementControl) => {
    const durationMs = getSentDurationMs({
      answer,
      failed: unsaved,
      measuredMs: clock.durationMs(),
    });

    setPressed(control);
    setUnsaved({ answer, durationMs });
    onAnswer(answer, durationMs);
  };

  const confirm = () => {
    if (value !== null && !locked) {
      send(value, "confirm");
    }
  };

  const hasTitle = !drawsOwnTitle(question.format);
  const hasSupport = questionHasSupport(question);

  return (
    <OnboardingTestQuestion
      answered={answered}
      groups={groups}
      onClose={onClose}
      onStop={
        (canStop ?? answered > 0)
          ? () => {
              setPressed("stop");
              onStop();
            }
          : undefined
      }
      stopHint={stopHint}
      stopWaits={locked}
      title={subject}
      total={total}
    >
      <OnboardingColumn
        bar={
          <PlacementActions
            canConfirm={canConfirm}
            failures={failures}
            onConfirm={confirm}
            onDontKnow={() => {
              if (second?.onPress) {
                setPressed("dontKnow");
                second.onPress();
                return;
              }

              send({ dontKnow: true }, "dontKnow");
            }}
            pending={pending}
            onRetry={onRetry}
            pressed={submission ? failedButton : pressed}
            second={second}
          />
        }
        // A question's title sits as far over its options as in a session and the wait's quiz.
        className="gap-5"
      >
        <QuestionPages
          fillsPage={questionFillsPage(question)}
          question={
            hasTitle && (
              <>
                {!hasSupport && media}
                <QuestionTitle {...titleProps} text={question.question} />
              </>
            )
          }
          support={
            hasSupport && (
              <>
                {media}
                <ItemSupport
                  context={question.context}
                  image={question.image}
                  visual={question.visual}
                />
              </>
            )
          }
        >
          {!hasSupport && !hasTitle && media}
          <QuestionInputs
            key={sent ? "submitted" : "open"}
            initial={sent}
            order={active && "order" in active ? active.order : undefined}
            allowBlank={false}
            disabled={locked}
            onChange={(answer) => setValue(answer && toTestAnswer(answer))}
            onSubmit={confirm}
            question={toTestInputs(question)}
            result={null}
            title={titleProps}
            trueFalseLabels={trueFalseLabels}
          />
        </QuestionPages>
      </OnboardingColumn>
    </OnboardingTestQuestion>
  );
}

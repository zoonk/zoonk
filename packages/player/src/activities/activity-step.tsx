"use client";
import {
  getActivityRoundedAnswer,
  getCheckedAnswerDigits,
} from "@zoonk/core/library/activities/activity-answers";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { RevealWhenShown } from "@zoonk/learn/_components/reveal-when-shown";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type PressGuard, usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import { NumericAnswerField } from "@zoonk/learn/questions/numeric-answer-field";
import { cn } from "@zoonk/ui/lib/utils";
import {
  exactFractionDigitsFor,
  formatLocalizedNumber,
  parseLocalizedNumber,
} from "@zoonk/utils/localized-number";
import { getUnitPosition } from "@zoonk/utils/math-answer";
import { countDecimalPlaces } from "@zoonk/utils/rounded-answer";
import { useEffect, useId, useState } from "react";
import { InteractiveStepLayout } from "../components/step-layouts";
import { LessonQuestion } from "../lesson/_components/lesson-step-text";
import { useLessonPlayer } from "../lesson/lesson-player-context";
import { PlayerInteractionContext, usePlayerInteractionState } from "../player-context";
import { ActivityBadge } from "./_components/activity-badge";
import { ActivityBoard } from "./_components/activity-board";
import { ActivityCanvasSkeleton } from "./_components/activity-canvas";
import { ActivityCheckQuestion } from "./_components/activity-check-question";
import { ActivityChoiceCheck } from "./_components/activity-choice-check";
import { answerOnCanvas, canvasKey } from "./_utils/canvas-answer";
import { expectedInputs } from "./_utils/practice-controls";
import { activityRenderers } from "./activity-registry";
import { type ActivityStepProps } from "./activity-renderer";
import { BrowserCanvas, CanvasBoundary } from "./browser-canvas";

function numericResult(isCorrect: boolean | null) {
  if (isCorrect === null) {
    return null;
  }

  return isCorrect ? "correct" : "wrong";
}

function ActivityCheckArea({
  answer,
  className,
  content,
  isCorrect,
  maximumFractionDigits,
  onAnswerChange,
  phase,
  places,
}: Pick<ActivityStepProps, "answer" | "content" | "isCorrect" | "onAnswerChange" | "phase"> & {
  className?: string;
  maximumFractionDigits?: number;
  places: number | null;
}) {
  const { check } = content;
  const locale = useAppLocale();
  const questionId = useId();
  const { actions } = useLessonPlayer();

  if (check.kind === "choice") {
    return (
      <ActivityChoiceCheck
        answer={answer}
        check={check}
        className={className}
        onAnswerChange={onAnswerChange}
        phase={phase}
      />
    );
  }

  if (check.kind === "numeric") {
    const value = numericValue(answer) ?? null;

    const result = phase === "checked" ? numericResult(isCorrect) : null;

    return (
      <div className={cn("flex flex-col gap-3", className)} data-slot="activity-numeric-check">
        <ActivityCheckQuestion id={questionId}>{check.question}</ActivityCheckQuestion>
        <NumericAnswerField
          entry={places === null ? null : { kind: "decimals", places }}
          labelledBy={questionId}
          locked={phase === "checked"}
          maximumFractionDigits={maximumFractionDigits}
          onChange={(number) =>
            onAnswerChange(number === null ? null : { kind: "numeric", value: number })
          }
          onSubmit={actions.check}
          result={result}
          unit={
            check.unit
              ? {
                  position: getUnitPosition({ language: locale, unit: check.unit }),
                  symbol: check.unit,
                }
              : null
          }
          value={value}
        />
      </div>
    );
  }

  return null;
}

/**
 * Stops the step's question from answering number keys the canvas is using, its key badges hidden in
 * place. When the canvas lets them go (the grid's values leave), the question takes the values' place,
 * so `guard` drops a quick second press meant for them.
 */
function QuestionKeys({
  children,
  guard,
  paused,
}: {
  children: React.ReactNode;
  guard: PressGuard;
  paused: boolean;
}) {
  const interactionState = usePlayerInteractionState();

  return (
    <PlayerInteractionContext value={paused ? "paused" : interactionState}>
      <div className={cn("contents", paused && "**:data-[slot=kbd]:invisible")} {...guard}>
        {children}
      </div>
    </PlayerInteractionContext>
  );
}

function numericValue(answer: ActivityStepProps["answer"]): number | undefined {
  return answer?.kind === "numeric" ? answer.value : undefined;
}

function displayedAnswer(
  answer: ActivityStepProps["answer"],
  maximumFractionDigits: number | undefined,
): ActivityStepProps["answer"] {
  if (answer?.kind !== "numeric") {
    return answer;
  }

  const locale = "en";

  const text = formatLocalizedNumber({
    grouping: false,
    locale,
    maximumFractionDigits,
    value: answer.value,
  });

  return { ...answer, value: parseLocalizedNumber({ locale, text }) ?? answer.value };
}

const CHART_PARTS = [
  "h2",
  '[data-slot="activity-badge"]',
  '[data-slot="activity-output-readouts"]',
  '[data-slot="activity-plot"] :is(p, text)',
].join(", ");

function chartArrives(content: ActivityStepProps["content"]) {
  return (
    !content.practice &&
    (content.template === "lineCrossing" || content.template === "formulaModel")
  );
}

function ActivityTitle({
  title,
  id,
}: {
  title: NonNullable<ActivityStepProps["title"]>;
  id: string;
}) {
  return typeof title === "string" ? <LessonQuestion id={id}>{title}</LessonQuestion> : title(id);
}

function checkedTarget(
  content: ActivityStepProps["content"],
  expected: ActivityStepProps["expected"],
) {
  return expected ?? getActivityExpected(content);
}

export function ActivityStep({
  before,
  after,
  answer,
  content,
  title = content.prompt,
  isCorrect,
  isLocked,
  onAnswerChange,
  phase,
  hasPicture = false,
  picture,
  readings,
  recap,
  restored,
  score,
  expected: checkedExpected,
  showsDebrief,
}: ActivityStepProps & { restored?: boolean; showsDebrief?: boolean }) {
  const labelId = useId();
  const { arrives } = useAnswerFeel();
  const { answersOnCanvas, badge, loadExplain } = activityRenderers[content.template];
  const places = getActivityRoundedAnswer(content)?.places ?? null;

  const expected = phase === "checked" ? checkedTarget(content, checkedExpected) : null;

  const badgeKind = content.practice ? null : badge(content);

  useEffect(() => {
    if (phase === "checked") {
      loadExplain();
    }
  }, [loadExplain, phase]);

  const [canvasAsks, setCanvasAsks] = useState(false);
  const [canvasHasKeys, setCanvasHasKeys] = useState(false);
  const questionGuard = usePressGuard(String(canvasHasKeys), { arrives: true });
  const [typedValue, setTypedValue] = useState<number>();
  const value = numericValue(answer);
  const { check } = content;
  const typedPlaces = typedValue === value ? countDecimalPlaces(typedValue ?? 0) : 0;

  function numericDigits(numericCheck: Extract<typeof check, { kind: "numeric" }>) {
    if (phase === "checked" && value !== undefined) {
      return getCheckedAnswerDigits({ content, isCorrect: isCorrect !== false, value });
    }

    return Math.max(
      exactFractionDigitsFor({
        expected: numericCheck.answer,
        tolerance: numericCheck.tolerance,
        value,
      }),
      places ?? 0,
      typedPlaces,
    );
  }

  const maximumFractionDigits = check.kind === "numeric" ? numericDigits(check) : undefined;

  const shownAnswer = phase === "checked" ? displayedAnswer(answer, maximumFractionDigits) : answer;

  const canvasAnswer = answerOnCanvas({ answer, content, expected, shownAnswer });
  const onCanvas = answersOnCanvas || expectedInputs(content);

  function changeCanvasAnswer(next: ActivityStepProps["answer"]) {
    setTypedValue(undefined);
    onAnswerChange(next);
  }

  function changeFieldAnswer(next: ActivityStepProps["answer"]) {
    setTypedValue(numericValue(next));
    onAnswerChange(next);
  }

  const reveal = arrives && phase === "checked";

  const board = (
    <ActivityBoard
      arrives={reveal}
      isLocked={Boolean(isLocked)}
      setCanvasAsks={setCanvasAsks}
      setCanvasHasKeys={setCanvasHasKeys}
    >
      <BrowserCanvas
        key={canvasKey(content, answer)}
        readings={readings}
        showsDebrief={showsDebrief}
        isCorrect={isCorrect}
        answer={canvasAnswer}
        content={content}
        expected={expected}
        labelId={labelId}
        onAnswerChange={changeCanvasAnswer}
        score={score}
        phase={phase}
      />
    </ActivityBoard>
  );

  const separateCheck = check.kind !== "interaction" && !onCanvas;

  function pages(canvas: React.ReactNode, turn?: React.ReactNode) {
    return (
      <QuestionPages
        fillsPage={separateCheck || hasPicture}
        support={
          <>
            <div
              className="flex flex-col gap-3"
              data-bar-anchor={answer?.kind === "revealed" ? "" : undefined}
            >
              {badgeKind && <ActivityBadge kind={badgeKind} over={[content.prompt]} />}
              <ActivityTitle title={title} id={labelId} />
              {before}
            </div>

            {picture}

            {separateCheck && canvas}
            {recap}
          </>
        }
      >
        {separateCheck ? turn : canvas}
        {after}
      </QuestionPages>
    );
  }

  const turn = separateCheck && !canvasAsks && (
    <QuestionKeys guard={questionGuard} paused={canvasHasKeys}>
      <ActivityCheckArea
        isCorrect={isCorrect}
        answer={answer}
        className="pt-2"
        content={content}
        maximumFractionDigits={maximumFractionDigits}
        onAnswerChange={changeFieldAnswer}
        phase={phase}
        places={places}
      />
    </QuestionKeys>
  );

  return (
    <InteractiveStepLayout data-slot="activity-step">
      <CanvasBoundary restored={restored} fallback={pages(<ActivityCanvasSkeleton />)}>
        {pages(board, turn)}
      </CanvasBoundary>
      {reveal && chartArrives(content) && <RevealWhenShown keepWhole={CHART_PARTS} />}
    </InteractiveStepLayout>
  );
}

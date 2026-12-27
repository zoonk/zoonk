"use client";
import {
  getActivityRoundedAnswer,
  getCheckedAnswerDigits,
} from "@zoonk/core/library/activities/activity-answers";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { RevealWhenShown } from "@zoonk/learn/_components/reveal-when-shown";
import { type PressGuard, usePressGuard } from "@zoonk/learn/_utils/use-press-guard";
import { cn } from "@zoonk/ui/lib/utils";
import {
  exactFractionDigitsFor,
  formatLocalizedNumber,
  parseLocalizedNumber,
} from "@zoonk/utils/localized-number";
import { countDecimalPlaces } from "@zoonk/utils/rounded-answer";
import { useEffect, useId, useState } from "react";
import { InteractiveStepLayout } from "../components/step-layouts";
import { LessonContext, LessonQuestion } from "../lesson/_components/lesson-step-text";
import { PlayerInteractionContext, usePlayerInteractionState } from "../player-context";
import { ActivityBadge } from "./_components/activity-badge";
import { ActivityBoard } from "./_components/activity-board";
import { ActivityCanvasSkeleton } from "./_components/activity-canvas";
import { ActivityCheckArea, numericValue } from "./_components/activity-check-area";
import { answerOnCanvas, canvasKey } from "./_utils/canvas-answer";
import { asksItsQuestion, getProblem } from "./_utils/hands-on-tools";
import { expectedInputs } from "./_utils/practice-controls";
import { activityRenderers } from "./activity-registry";
import { type ActivityStepProps } from "./activity-renderer";
import { BrowserCanvas, CanvasBoundary } from "./browser-canvas";
import { PatternTask } from "./pattern-tester/pattern-task";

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

/** What the learner has to know, over the line that asks for it, so the two are read in order. */
function Problem({ content }: Pick<ActivityStepProps, "content">) {
  return content.template === "patternTester" ? (
    <p className="text-base leading-relaxed">
      <PatternTask literalNumbers={content.fields.mode === "regex"} text={content.fields.task} />
    </p>
  ) : (
    <LessonContext>{getProblem(content)}</LessonContext>
  );
}

/** The problem and the one line that asks for something: the tool's own, or its question's. */
function ActivityHead({
  before,
  canvasAsks,
  content,
  id,
  title,
}: Pick<ActivityStepProps, "before" | "content"> & {
  /** The canvas has its own thing to do first, which its instruction asks for. */
  canvasAsks: boolean;
  id: string;
  title: NonNullable<ActivityStepProps["title"]>;
}) {
  const { check, practice, prompt, template } = content;
  const badgeKind = practice ? null : activityRenderers[template].badge(content);

  const asked =
    title === prompt && !canvasAsks && asksItsQuestion(content) && "question" in check
      ? check.question
      : title;

  return (
    <>
      {badgeKind && <ActivityBadge kind={badgeKind} over={[prompt]} />}
      {before ?? <Problem content={content} />}
      {typeof asked === "string" ? <LessonQuestion id={id}>{asked}</LessonQuestion> : asked(id)}
    </>
  );
}

export function ActivityStep({
  before,
  after,
  answer,
  content,
  title = content.prompt,
  isCorrect,
  isLocked,
  missed = false,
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
  const { answersOnCanvas, loadExplain } = activityRenderers[content.template];
  const places = getActivityRoundedAnswer(content)?.places ?? null;

  const expected = phase === "checked" ? (checkedExpected ?? getActivityExpected(content)) : null;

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
        missed={missed}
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
              <ActivityHead
                before={before}
                canvasAsks={canvasAsks}
                content={content}
                id={labelId}
                title={title}
              />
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
        missed={missed}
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

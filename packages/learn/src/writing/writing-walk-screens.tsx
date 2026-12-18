"use client";

import { type WritingPrompt, type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Disclosure } from "../_components/disclosure";
import { ListGroup } from "../_components/list-group";
import { DoneMark } from "../_components/status-mark";
import { StepCard, StepHeader, StepTitle } from "../_components/step-card";
import { type AnsweredQuestion, WritingClosingRows } from "./writing-closing-rows";
import {
  FIRST_CORRECTIONS,
  WritingCorrectionList,
  useCorrectionsCount,
  useCorrectionsTitle,
} from "./writing-corrections";
import { CriterionStandingOf, WritingCriterionRows } from "./writing-criteria";
import { useAllFeedbackName } from "./writing-feedback-menu";
import { WritingFixBody, WritingFixCard, getFocusCriterion } from "./writing-fix";
import { PointsHeader, ZeroHeader } from "./writing-points-header";
import { CriterionStanding } from "./writing-scored-name";
import { type WalkScreen } from "./writing-walk";
import { useZeroStepTitle } from "./writing-zero-step";

export type WritingWalkProps = {
  answersHref?: string | null;
  /** The answer before its rewrite, beside the score. */
  firstDraft?: WritingResult;
  grade: WritingResult;
  prompt: WritingPrompt;
  question?: AnsweredQuestion | null;
  /** Opened again from the answers: the criterion the next step works on is open. */
  reopened?: boolean;
  /** Where the answer is kept, it can be written again from there. */
  rewritable?: boolean;
  text: string;
};

type Criterion = WritingResult["criteria"][number];

/** A criterion's whole comment, never cut; with the check where it's what the answer earned. */
function OpeningComment({ criterion, earned }: { criterion: Criterion; earned: boolean }) {
  return (
    <p className="flex items-start gap-3 text-pretty">
      {earned && <DoneMark className="mt-1" />}
      <span className="min-w-0">{criterion.comment}</span>
    </p>
  );
}

/** Levels have no number: a criterion the answer completed stands in its place. */
function LevelsHeader({ criterion }: { criterion: Criterion }) {
  return (
    <StepHeader className="gap-3">
      <StepTitle className="text-xl">{criterion.name}</StepTitle>
      <span className="text-muted-foreground text-xs">
        <CriterionStanding level={criterion.level} score={null} />
      </span>
    </StepHeader>
  );
}

/** A score to show: points, or the zero an answer graded in levels got by a rule. */
function hasScore(grade: WritingResult): boolean {
  return grade.kind === "points" || Boolean(grade.zeroReason);
}

function ScoreHeading({ firstDraft, grade, prompt }: WritingWalkProps) {
  if (grade.kind === "points") {
    return <PointsHeader firstDraft={firstDraft} grade={grade} prompt={prompt} />;
  }

  if (grade.zeroReason) {
    return <ZeroHeader firstDraft={firstDraft} quote={grade.zeroQuote} reason={grade.zeroReason} />;
  }

  return null;
}

/** The score, then one comment: what a criterion with full marks earned, or what the step is about. */
function ScoreScreen(props: WritingWalkProps) {
  const { grade } = props;
  const opening = grade.guide.steps.find((step) => step.kind === "score");
  const comment = opening?.kind === "score" ? opening.comment : null;
  const criterion = comment && grade.criteria.find(({ id }) => id === comment.criterionId);

  return (
    <StepCard className="items-stretch gap-8">
      {hasScore(grade) ? (
        <ScoreHeading {...props} />
      ) : (
        criterion && <LevelsHeader criterion={criterion} />
      )}
      {criterion && comment && <OpeningComment criterion={criterion} earned={comment.earned} />}
    </StepCard>
  );
}

/**
 * The one change that helps most: its criterion and where it stands, the step as an action, the
 * learner's passage, what to do and how it could read. With no title, the criterion names it.
 */
function FixScreen({ grade }: WritingWalkProps) {
  const step = grade.nextStep;
  const criterion = getFocusCriterion(grade);

  if (step?.kind !== "criterion") {
    return null;
  }

  const labeled = step.title !== null && criterion && grade.criteria.length > 1;

  return (
    <WritingFixCard
      example={step.example}
      label={
        labeled && (
          <div className="flex flex-col gap-1.5">
            <p className="text-muted-foreground text-sm text-pretty">{criterion.name}</p>
            <span className="text-muted-foreground text-xs">
              <CriterionStandingOf criterion={criterion} grade={grade} />
            </span>
          </div>
        )
      }
      quote={step.quote}
      text={step.text}
      title={step.title ?? criterion?.name ?? ""}
    />
  );
}

function useRuleStep(grade: WritingResult, lines: number | null) {
  const t = useExtracted();
  const zeroTitle = useZeroStepTitle();
  const step = grade.nextStep;

  if (!step) {
    return null;
  }

  switch (step.kind) {
    case "limit":
      return {
        example: null,
        text: lines
          ? t("Graders stop at line {lines}, so the rest isn’t read.", { lines: String(lines) })
          : t("Graders stop at the line limit, so the rest isn’t read."),
        title: lines
          ? t("Fit it in {lines} lines", { lines: String(lines) })
          : t("Fit it in the line limit"),
      };
    case "short":
      return {
        example: null,
        text: t("This answer is too short to grade. Add more and send it again."),
        title: t("Write a longer answer"),
      };
    case "zero":
      return {
        example: step.example,
        text: step.text,
        title: zeroTitle(grade.zeroKind) ?? t("Answer the question asked"),
      };
    case "criterion":
      return null;
    default:
      return step.kind satisfies never;
  }
}

/** The rows under everything: the corrections, the question, the text and where it's kept. */
function ClosingRows(props: WritingWalkProps) {
  const { answersHref, grade, prompt, question, rewritable = false, text } = props;
  const correctionsTitle = useCorrectionsTitle();
  const correctionsCount = useCorrectionsCount();

  return (
    <>
      {grade.errors.length > 0 && (
        <Disclosure aside={correctionsCount(grade)} icon={null} title={correctionsTitle}>
          <WritingCorrectionList errors={grade.errors} />
        </Disclosure>
      )}
      <WritingClosingRows
        answersHref={answersHref}
        grade={grade}
        prompt={prompt}
        question={question}
        rewritable={rewritable}
        text={text}
      />
    </>
  );
}

/**
 * A rule's step: text past the line limit, or what to do when there's no grade to learn from. A
 * zeroed answer or one too short to grade ends here, so the rest of the answer follows it.
 */
function RuleScreen(props: WritingWalkProps) {
  const { grade, prompt } = props;
  const rule = useRuleStep(grade, prompt.lines);
  const ends = grade.nextStep?.kind !== "limit";

  if (!rule) {
    return null;
  }

  return (
    <StepCard className="items-stretch gap-6">
      <StepTitle>{rule.title}</StepTitle>
      <WritingFixBody example={rule.example} text={rule.text} />
      {ends && (
        <ListGroup className="border-border border-t">
          <ClosingRows {...props} />
        </ListGroup>
      )}
    </StepCard>
  );
}

function CorrectionsScreen({ grade }: WritingWalkProps) {
  const title = useCorrectionsTitle();
  const count = useCorrectionsCount();

  return (
    <StepCard className="items-stretch gap-4">
      <StepTitle className="flex items-baseline justify-between gap-4">
        <span>{title}</span>
        <span className="text-muted-foreground text-base font-normal tracking-normal tabular-nums">
          {count(grade)}
        </span>
      </StepTitle>
      <WritingCorrectionList errors={grade.errors} first={FIRST_CORRECTIONS} />
    </StepCard>
  );
}

/**
 * Everything at once, folded: the score, a row per criterion (or per item, where one criterion
 * sums them up) that opens in place, then the corrections, the question and the text.
 */
function EverythingScreen(props: WritingWalkProps) {
  const allFeedback = useAllFeedbackName();
  const { grade, reopened = false } = props;
  const scored = hasScore(grade);

  return (
    <StepCard className="items-stretch gap-6">
      {scored ? (
        <ScoreHeading {...props} />
      ) : (
        <StepTitle className="sr-only">{allFeedback}</StepTitle>
      )}
      <ListGroup className={cn(scored && "border-border border-t")}>
        <WritingCriterionRows grade={grade} open={reopened ? "focus" : "none"} />
        <ClosingRows {...props} />
      </ListGroup>
    </StepCard>
  );
}

export function WritingWalkScreen({
  lead,
  screen,
  ...props
}: WritingWalkProps & {
  /** What leads the screen where a result shows several answers: which one this is. */
  lead?: React.ReactNode;
  screen: WalkScreen;
}) {
  const content = () => {
    switch (screen) {
      case "score":
        return <ScoreScreen {...props} />;
      case "fix":
        return <FixScreen {...props} />;
      case "corrections":
        return <CorrectionsScreen {...props} />;
      case "everything":
        return <EverythingScreen {...props} />;
      case "limit":
      case "short":
      case "zero":
        return <RuleScreen {...props} />;
      default:
        return screen satisfies never;
    }
  };

  return (
    <div className="flex flex-col gap-6" data-slot="writing-result">
      {lead}
      {content()}
    </div>
  );
}

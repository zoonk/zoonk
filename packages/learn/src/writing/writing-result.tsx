"use client";

import { type WritingPrompt, type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { useExtracted } from "next-intl";
import { PageSectionTitle } from "../_components/page";
import { StepRow, StepRows, StepTitle } from "../_components/step-card";
import { type NextStep, getNextStep } from "./next-step";
import { type AnsweredQuestion, WritingClosingRows } from "./writing-closing-rows";
import { WritingCorrections } from "./writing-corrections";
import { WritingCriteria, isUmbrellaCriterion } from "./writing-criteria";
import { NextStepCard, NothingLeftComment } from "./writing-next-step";
import { PointsHeader, ZeroHeader } from "./writing-points-header";
import { useZeroStepTitle } from "./writing-zero-step";

function WritingNextStep({
  grade,
  lines,
  step,
}: {
  grade: WritingResult;
  lines: number | null;
  step: NextStep;
}) {
  const t = useExtracted();
  const zeroTitle = useZeroStepTitle();
  const hasScore = grade.kind === "points" || Boolean(grade.zeroReason);

  if (step.kind === "corrections") {
    return hasScore ? null : (
      <StepTitle className="sr-only">{t("Every criterion is complete.")}</StepTitle>
    );
  }

  if (step.kind === "done") {
    return <NothingLeftComment hasScore={hasScore} />;
  }

  if (step.kind === "short") {
    return (
      <NextStepCard
        hasScore={hasScore}
        example={null}
        quote={null}
        text={t("This answer is too short to grade. Add more and send it again.")}
        title={t("Write a longer answer")}
      />
    );
  }

  if (step.kind === "limit") {
    return (
      <NextStepCard
        hasScore={hasScore}
        example={null}
        quote={null}
        text={
          lines
            ? t("Graders stop at line {lines}, so the rest isn’t read.", { lines: String(lines) })
            : t("Graders stop at the line limit, so the rest isn’t read.")
        }
        title={
          lines
            ? t("Fit it in {lines} lines", { lines: String(lines) })
            : t("Fit it in the line limit")
        }
      />
    );
  }

  if (step.kind === "zero") {
    const title = zeroTitle(step.zeroKind);

    return title ? (
      <NextStepCard
        hasScore={hasScore}
        example={step.example}
        quote={null}
        text={step.text}
        title={title}
      />
    ) : (
      <NextStepCard
        hasScore={hasScore}
        example={null}
        quote={null}
        text={step.text || t("Rewrite it following the rule above.")}
        title={t("Answer the question asked")}
      />
    );
  }

  return (
    <NextStepCard
      hasScore={hasScore}
      example={step.example}
      quote={step.quote}
      text={step.text}
      title={step.title ?? t("What to rewrite")}
    />
  );
}

/** What a rewrite changed, by criterion: only after a second version. */
function WritingProgress({ grade }: { grade: WritingResult }) {
  const t = useExtracted();
  const name = (id: string) => grade.criteria.find((criterion) => criterion.id === id)?.name ?? id;
  const fixed = grade.progress?.fixed ?? [];
  const persists = grade.progress?.persists ?? [];

  if ((fixed.length === 0 && persists.length === 0) || isUmbrellaCriterion(grade)) {
    return null;
  }

  return (
    <StepRows aria-label={t("Since your last version")} className="-my-3">
      {fixed.length > 0 && (
        <StepRow>
          <span className="min-w-0 flex-1">
            <span className="text-success-text font-medium">{t("You improved")}</span>
            {" · "}
            {fixed.map((id) => name(id)).join(", ")}
          </span>
        </StepRow>
      )}
      {persists.length > 0 && (
        <StepRow>
          <span className="text-muted-foreground min-w-0 flex-1">
            {t("Still to work on: {criteria}", {
              criteria: persists.map((id) => name(id)).join(", "),
            })}
          </span>
        </StepRow>
      )}
    </StepRows>
  );
}

/**
 * A graded written answer, read top to bottom as a tutor would give it: the score, the one change
 * that helps most, what each thing the board marks got and why, the language corrections (first when
 * they're all that's left), then the question and the text, folded.
 */
export function WritingResultView({
  answersHref,
  eyebrow,
  firstDraft,
  grade,
  note,
  prompt,
  question,
  reopened = false,
  text,
}: {
  answersHref?: string | null;
  /** Which answer this is, where a result shows several (a written test). */
  eyebrow?: string | null;
  firstDraft?: WritingResult;
  grade: WritingResult;
  note?: React.ReactNode;
  prompt: WritingPrompt;
  question?: AnsweredQuestion | null;
  /** Opened from the page that lists past answers, so it isn't told where they're kept. */
  reopened?: boolean;
  text: string;
}) {
  const step = getNextStep({ grade, text });
  const onlyCorrections = step.kind === "corrections";
  const corrections = <WritingCorrections errors={grade.errors} />;

  return (
    <div className="flex flex-col gap-10" data-slot="writing-result">
      {/* A heading, not a chip: one chip sits over a title, and the next step has its own. */}
      {(eyebrow || note) && (
        <div className="flex flex-col gap-1">
          {eyebrow && <PageSectionTitle>{eyebrow}</PageSectionTitle>}
          {note}
        </div>
      )}
      {grade.kind === "points" && (
        <PointsHeader firstDraft={firstDraft} grade={grade} prompt={prompt} />
      )}
      {grade.kind === "levels" && grade.zeroReason && (
        <ZeroHeader firstDraft={firstDraft} quote={grade.zeroQuote} reason={grade.zeroReason} />
      )}
      {/* A zeroed answer's one step is the rule it broke: no criterion to compare yet. */}
      {step.kind !== "zero" && <WritingProgress grade={grade} />}
      <WritingNextStep grade={grade} lines={prompt.lines} step={step} />
      {onlyCorrections && corrections}
      <WritingCriteria grade={grade} step={step} />
      {!onlyCorrections && corrections}
      <WritingClosingRows
        answersHref={answersHref}
        grade={grade}
        prompt={prompt}
        question={question}
        reopened={reopened}
        text={text}
      />
    </div>
  );
}

"use client";

import { type WritingPrompt, type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { useExtracted } from "next-intl";
import { PageSectionTitle } from "../_components/page";
import { StepRow, StepRows } from "../_components/step-card";
import { getNextStep } from "./next-step";
import { WritingCriteria } from "./writing-criteria";
import { NextStepCard, NothingLeftComment } from "./writing-next-step";
import { PointsHeader, ZeroHeader } from "./writing-points-header";
import { WritingMarkedText } from "./writing-text";
import { useZeroStepTitle } from "./writing-zero-step";

function WritingNextStep({
  grade,
  lines,
  text,
}: {
  grade: WritingResult;
  lines: number | null;
  text: string;
}) {
  const t = useExtracted();
  const zeroTitle = useZeroStepTitle();
  const step = getNextStep({ grade, text });
  const hasScore = grade.kind === "points" || Boolean(grade.zeroReason);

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
      <NextStepCard hasScore={hasScore} example={null} quote={null} title={title} />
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

  if (fixed.length === 0 && persists.length === 0) {
    return null;
  }

  return (
    <StepRows aria-label={t("Since your last version")}>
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
 * A graded written answer: with a scale, the range, its parts and the passage to rewrite; without
 * one, no total, the one change that helps most and a level per criterion. Then the text as sent.
 */
export function WritingResultView({
  eyebrow,
  firstDraft,
  grade,
  note,
  prompt,
  text,
}: {
  /** Which answer this is, where a result shows several (a written test). */
  eyebrow?: string | null;
  firstDraft?: WritingResult;
  grade: WritingResult;
  note?: React.ReactNode;
  prompt: WritingPrompt;
  text: string;
}) {
  return (
    <div className="flex flex-col gap-10" data-slot="writing-result">
      <div className="flex flex-col gap-6">
        {/* A heading, not a chip: one chip sits over a title, and the next step has its own. */}
        {(eyebrow || note) && (
          <div className="flex flex-col gap-1">
            {eyebrow && <PageSectionTitle>{eyebrow}</PageSectionTitle>}
            {note}
          </div>
        )}
        {grade.kind === "points" && (
          <PointsHeader firstDraft={firstDraft} grade={grade} prompt={prompt} text={text} />
        )}
        {grade.kind === "levels" && grade.zeroReason && (
          <ZeroHeader firstDraft={firstDraft} reason={grade.zeroReason} />
        )}
        {/* A zeroed answer's one step is the rule it broke: no criterion to compare yet. */}
        {getNextStep({ grade, text }).kind !== "zero" && <WritingProgress grade={grade} />}
        <WritingNextStep grade={grade} lines={prompt.lines} text={text} />
      </div>
      <WritingCriteria grade={grade} prompt={prompt} />
      <WritingMarkedText grade={grade} lines={prompt.lines} text={text} />
    </div>
  );
}

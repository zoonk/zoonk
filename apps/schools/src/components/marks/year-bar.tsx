"use client";

import { getCouncilPath } from "@/lib/school-paths";
import { type ClassPapers } from "@zoonk/core/schools/marks/get-marks";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { ResultDecision } from "./result-decision";

export function YearBar({
  onReview,
  papers,
}: {
  onReview: (() => void) | null;
  papers: ClassPapers;
}) {
  const t = useExtracted();

  const {
    classId,
    year: { isClosed, mayClose, toDecide, waiting, shown },
    timeZone,
    nextSharing,
  } = papers;

  const allClosed = papers.closedTerms.length === papers.facts.terms.length;

  if (!mayClose || (!isClosed && (!allClosed || (toDecide === 0 && waiting > 0)))) {
    return null;
  }

  if (onReview) {
    return (
      <BottomBar>
        <EnterButton onClick={onReview}>{t("Review the year")}</EnterButton>
      </BottomBar>
    );
  }

  if (!isClosed && toDecide > 0) {
    return (
      <BottomBar>
        <EnterLink href={getCouncilPath(classId)}>
          {t("{count, plural, one {Decide about # student} other {Decide about # students}}", {
            count: toDecide,
          })}
        </EnterLink>
      </BottomBar>
    );
  }

  return (
    <ResultDecision
      sharesWithFamilies={papers.sharesWithFamilies}
      key={String(isClosed)}
      closed={isClosed}
      scope={{ classId }}
      subject={t("{name} · Whole year", { name: papers.facts.className })}
      shown={shown}
      timeZone={timeZone}
      nextSharing={nextSharing}
      closeLabel={t({
        description: "Writes down who passed the year in one class, for good.",
        message: "Close the year",
      })}
    />
  );
}

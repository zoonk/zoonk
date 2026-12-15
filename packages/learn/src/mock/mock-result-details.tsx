"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "../_components/details-drawer";
import { useMockScreen } from "./mock-context";
import { useMockNumber } from "./mock-labels";
import { useMockAbout } from "./mock-notes";
import { MockResultInsights, useHasInsights } from "./mock-result-insights";
import { MockResultPoints } from "./mock-result-points";
import { ResultSection } from "./mock-result-section";
import { hasTestRows } from "./mock-result-test-rows";

function usePassMarks() {
  const t = useExtracted();
  const { runner } = useMockScreen();
  const number = useMockNumber();
  const { passMarks, scoreNotes } = runner.view;
  const { scale } = scoreNotes;
  const passing = scale?.passScore ?? null;

  if (!passMarks && passing === null) {
    return null;
  }

  return (
    <ResultSection title={t("To pass")}>
      <div className="text-muted-foreground flex flex-col gap-1 text-sm">
        {scale && passing !== null && (
          <p className="text-foreground font-medium tabular-nums">
            {t("{correct} of {total}", { correct: number(passing), total: number(scale.max) })}
          </p>
        )}
        {passMarks?.texts.map((text) => (
          <p key={text} lang={passMarks.language}>
            {text}
          </p>
        ))}
      </div>
    </ResultSection>
  );
}

/**
 * The result answers "how did it go?" and "what did I miss?" on the page. Every table and caveat
 * behind the number waits here, for the learner who asks.
 */
export function MockResultDetails({ result }: { result: MockResult }) {
  const t = useExtracted();
  const { runner } = useMockScreen();
  const about = useMockAbout(runner.view);
  const passMarks = usePassMarks();
  const hasInsights = useHasInsights();
  const hasPoints = hasTestRows(result.points);

  if (!hasPoints && !passMarks && !hasInsights && !about) {
    return null;
  }

  return (
    <DetailsDrawer label={t("Details")} title={t("Details")} trigger="bar">
      <div className="flex flex-col gap-8 [&_[data-slot=step-rows]:last-child>li:last-child]:min-h-0 [&_[data-slot=step-rows]:last-child>li:last-child]:pb-0">
        {hasPoints && result.points && <MockResultPoints points={result.points} />}
        {passMarks}
        {hasInsights && <MockResultInsights />}
        {about && <ResultSection title={t("About this mock exam")}>{about}</ResultSection>}
      </div>
    </DetailsDrawer>
  );
}

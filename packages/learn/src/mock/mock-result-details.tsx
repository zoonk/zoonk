"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "../_components/details-drawer";
import { useMockScreen } from "./mock-context";
import { useMockNumber } from "./mock-labels";
import { useMockAbout } from "./mock-notes";
import { MockResultExport } from "./mock-result-export";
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

/** What a learner can misread in the score: an estimate's reach, and blanks counted as misses. */
function useScoreRules(result: MockResult) {
  const t = useExtracted();

  const lines = [
    result.irt &&
      t(
        "The estimate uses the difficulty of the questions you answered. Getting them all right can still leave room for a higher score on a harder test.",
      ),
    !result.net && result.blank > 0 && t("Blank answers count as wrong."),
  ].filter((line) => typeof line === "string");

  if (lines.length === 0) {
    return null;
  }

  return (
    <ResultSection title={t("How the score works")}>
      <div className="text-muted-foreground flex flex-col gap-1 text-sm">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
    </ResultSection>
  );
}

/**
 * The result answers "how did it go?" and "what did I miss?" on the page. Every table and caveat
 * behind the number waits here, for the learner who asks, with the file that takes all of it away.
 */
export function MockResultDetails({ result }: { result: MockResult }) {
  const t = useExtracted();
  const { runner } = useMockScreen();
  const about = useMockAbout(runner.view);
  const passMarks = usePassMarks();
  const scoreRules = useScoreRules(result);
  const hasInsights = useHasInsights();
  const hasPoints = hasTestRows(result.points);

  // The sheet always has its export, so it shows even when nothing else qualifies the score.
  return (
    <DetailsDrawer
      footer={<MockResultExport />}
      label={t("Details")}
      title={t("Details")}
      trigger="bar"
    >
      <div className="flex flex-col gap-8 [&_[data-slot=step-rows]:last-child>.step-row:last-child]:min-h-0 [&_[data-slot=step-rows]:last-child>.step-row:last-child]:pb-0">
        {hasPoints && result.points && <MockResultPoints points={result.points} />}
        {passMarks}
        {scoreRules}
        {hasInsights && <MockResultInsights />}
        {about && <ResultSection title={t("About this mock exam")}>{about}</ResultSection>}
      </div>
    </DetailsDrawer>
  );
}

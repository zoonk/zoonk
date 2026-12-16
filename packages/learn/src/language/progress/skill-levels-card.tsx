"use client";

import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { MeterTick } from "@zoonk/ui/components/meter";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PageSectionTitle } from "../../_components/page";
import { usePlanScreen } from "../../plan/plan-context";
import { getLevelShare } from "../_utils/level-scale";
import { useSkillName } from "../_utils/use-skill-name";
import { LevelBar } from "../level-bar";
import { SavedLevelRanges } from "../level-test/level-test-parts";
import { useLevelTestName } from "../level-test/use-level-test-name";
import { NoLessonLevel } from "./level-value";

type LanguageSkillLevel = LanguageProgressView["levels"][number];

function TargetLabel({ target }: Pick<LanguageProgressView, "target">) {
  const t = useExtracted();

  if (!target) {
    return null;
  }

  return (
    <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <span aria-hidden="true" className="bg-foreground h-3 w-0.5 rounded-full" />
      {t("Goal {level}", { level: target.label })}
    </p>
  );
}

function useEstimatedLevel() {
  const t = useExtracted();

  return ({ label, skill }: LanguageSkillLevel): string => {
    switch (skill) {
      case "listening":
        return t("Estimated listening level: {level}", { level: label });
      case "reading":
        return t("Estimated reading level: {level}", { level: label });
      case "speaking":
        return t("Estimated speaking level: {level}", { level: label });
      case "writing":
        return t("Estimated writing level: {level}", { level: label });
      default:
        return skill satisfies never;
    }
  };
}

/** The grid's name column fits only the skill's name, so the full sentence is what's read aloud. */
function LevelRow({
  level,
  targetShare,
}: {
  level: LanguageSkillLevel;
  targetShare: number | null;
}) {
  const t = useExtracted();
  const skillName = useSkillName();
  const estimatedLevel = useEstimatedLevel();

  return (
    <li className="col-span-full grid min-h-11 grid-cols-subgrid items-center gap-y-1.5 py-2.5">
      <span className="sr-only">{estimatedLevel(level)}</span>
      <span
        aria-hidden="true"
        className="col-span-full min-w-0 text-sm font-medium @min-[21rem]/levels:col-span-1"
      >
        {skillName(level.skill)}
      </span>
      <span className="relative">
        <LevelBar score={level.score} />
        {targetShare !== null && <MeterTick share={targetShare} />}
      </span>
      <span className="flex items-center justify-end gap-0.5 font-mono text-xs font-medium tabular-nums">
        <span aria-hidden="true">{level.label}</span>
        {level.trend === "up" && (
          <ArrowUpIcon
            aria-label={t("up since you started")}
            className="text-success-text size-3.5 shrink-0"
          />
        )}
        {level.trend === "down" && (
          <ArrowDownIcon
            aria-label={t("down since you started")}
            className="text-muted-foreground size-3.5 shrink-0"
          />
        )}
        {level.trend === "same" && <span aria-hidden="true" className="size-3.5 shrink-0" />}
      </span>
    </li>
  );
}

function PracticeEstimates({ levels, target }: Pick<LanguageProgressView, "levels" | "target">) {
  const t = useExtracted();
  const targetShare = target ? getLevelShare(target.score) : null;

  return (
    <section className="col-span-full grid grid-cols-subgrid gap-y-3">
      <div className="col-span-full flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <PageSectionTitle>{t("Practice estimates")}</PageSectionTitle>
        <TargetLabel target={target} />
      </div>
      {levels.length === 0 ? (
        <>
          <div className="relative col-span-full" aria-hidden="true">
            <LevelBar range={undefined} />
            {targetShare !== null && <MeterTick share={targetShare} />}
          </div>
          <p className="text-muted-foreground col-span-full text-sm">
            {t("Your level shows here once you practice.")}
          </p>
        </>
      ) : (
        <div className="col-span-full grid grid-cols-subgrid items-center">
          <span
            aria-hidden="true"
            className="text-muted-foreground text-2xs grid grid-cols-6 gap-0.5 text-center font-mono font-medium @min-[21rem]/levels:col-start-2"
          >
            {CEFR_LEVELS.map((band) => (
              <span key={band}>{band}</span>
            ))}
          </span>
          <ul
            aria-label={t("Practice estimates")}
            className="col-span-full grid grid-cols-subgrid divide-y"
          >
            {levels.map((item) => (
              <LevelRow key={item.skill} level={item} targetShare={targetShare} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function SkillLevelsCard({ progress }: { progress: LanguageProgressView }) {
  const t = useExtracted();
  const { placementTest } = usePlanScreen().plan;
  const testName = useLevelTestName();
  const result = placementTest?.kind === "language" ? placementTest.result : null;
  const ranges = result?.ranges;
  const { level } = progress;

  return (
    <>
      <section className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <PageSectionTitle>{t("Lesson level")}</PageSectionTitle>
          <span className="text-muted-foreground font-mono text-sm font-medium">
            {level?.label ?? <NoLessonLevel />}
          </span>
        </div>
      </section>
      <div className="@container/levels">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-7 @min-[21rem]/levels:grid-cols-[fit-content(40%)_minmax(0,1fr)_auto]">
          <PracticeEstimates levels={progress.levels} target={progress.target} />
          {(ranges?.reading || ranges?.listening) && (
            <section className="col-span-full grid grid-cols-subgrid gap-y-1">
              <PageSectionTitle className="col-span-full">
                {testName(progress.goal.targetLanguage)}
              </PageSectionTitle>
              <SavedLevelRanges ranges={ranges} />
            </section>
          )}
        </div>
      </div>
    </>
  );
}

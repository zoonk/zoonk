"use client";

import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { MeterTick } from "@zoonk/ui/components/meter";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { ArrowDownIcon, ArrowUpIcon, TrendingUpIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { PageSectionTitle } from "../../_components/page";
import { usePlanScreen } from "../../plan/plan-context";
import { getLevelShare, listRises } from "../_utils/level-scale";
import { useSkillName } from "../_utils/use-skill-name";
import { LevelBar } from "../level-bar";
import { useLevelRangeFacts } from "../level-test/level-test-parts";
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

function useRisenEstimate() {
  const t = useExtracted();

  return ({ label, skill }: LanguageSkillLevel): string => {
    switch (skill) {
      case "listening":
        return t("Your listening estimate has risen to {level} since you started", {
          level: label,
        });
      case "reading":
        return t("Your reading estimate has risen to {level} since you started", { level: label });
      case "speaking":
        return t("Your speaking estimate has risen to {level} since you started", { level: label });
      case "writing":
        return t("Your writing estimate has risen to {level} since you started", { level: label });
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
        className="col-span-full min-w-0 text-sm font-medium @min-[21rem]:col-span-1"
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

function RiseLine({ levels }: { levels: LanguageSkillLevel[] }) {
  const t = useExtracted();
  const format = useFormatter();
  const skillName = useSkillName();
  const risenEstimate = useRisenEstimate();
  const rises = listRises(levels);
  const [only] = rises;

  if (!only) {
    return null;
  }

  return (
    <p className="flex items-start gap-3 text-sm">
      <LineMarker aria-hidden="true">
        <TrendingUpIcon className="text-success-text size-4" />
      </LineMarker>
      {rises.length === 1
        ? risenEstimate(only)
        : t({
            description:
              'Two or more skills\' levels rose since the learner started. {skills} lists them: "Speaking and Writing".',
            message: "{skills} estimates have risen since you started",
            values: { skills: format.list(rises.map((rise) => skillName(rise.skill))) },
          })}
    </p>
  );
}

export function SkillLevelsCard({ progress }: { progress: LanguageProgressView }) {
  const t = useExtracted();
  const { placementTest } = usePlanScreen().plan;
  const formatRanges = useLevelRangeFacts();
  const testName = useLevelTestName();
  const result = placementTest?.kind === "language" ? placementTest.result : null;
  const ranges = result ? formatRanges(result.ranges) : [];
  const { level, levels, target } = progress;
  const targetShare = target ? getLevelShare(target.score) : null;

  return (
    <>
      <section className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <PageSectionTitle>{t("Lesson level")}</PageSectionTitle>
          <span className="font-mono text-sm font-medium">{level?.label ?? <NoLessonLevel />}</span>
        </div>
      </section>
      <section className="@container flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <PageSectionTitle>{t("Practice estimates")}</PageSectionTitle>
          <TargetLabel target={target} />
        </div>
        {levels.length === 0 ? (
          <>
            <div className="relative" aria-hidden="true">
              <LevelBar range={undefined} />
              {targetShare !== null && <MeterTick share={targetShare} />}
            </div>
            <p className="text-muted-foreground text-sm">
              {t("Your level shows here once you practice.")}
            </p>
          </>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 @min-[21rem]:grid-cols-[fit-content(40%)_minmax(0,1fr)_auto]">
              <span
                aria-hidden="true"
                className="text-muted-foreground text-2xs grid grid-cols-6 gap-0.5 text-center font-mono font-medium @min-[21rem]:col-start-2"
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
            <RiseLine levels={levels} />
            <p className="text-muted-foreground text-sm">
              {t(
                "These estimates guide practice difficulty. Certificates follow the lessons completed in your plan.",
              )}
            </p>
          </>
        )}
      </section>
      {ranges.length > 0 && (
        <section className="flex flex-col gap-1">
          <PageSectionTitle>{testName(progress.goal.targetLanguage)}</PageSectionTitle>
          {ranges.map((fact) => (
            <p className="text-sm" key={fact}>
              {fact}
            </p>
          ))}
        </section>
      )}
    </>
  );
}

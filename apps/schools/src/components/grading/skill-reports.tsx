"use client";

import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { useExtracted } from "next-intl";
import { type GradingGroup } from "./grading-view";
import { useGradingChange } from "./use-grading-change";

/**
 * Whether some grades' reports have a level for each official skill instead of one for each subject. It takes
 * levels, so it's here for grades that have them, and for those where it's the custom, which start from the
 * place's own.
 */
export function SkillReportsSwitch({
  canChange,
  group: { grades, isBySkill, scale, skillLevels },
  yearId,
}: {
  canChange: boolean;
  group: GradingGroup;
  yearId: string;
}) {
  const t = useExtracted();
  const { asking, pending, submit } = useGradingChange({ grades, yearId });
  const hasLevels = scale?.kind === "levels";

  if (!canChange || !(hasLevels || skillLevels)) {
    return null;
  }

  const turn = (isOn: boolean) =>
    submit({
      bySkill: isOn,
      ...(isOn &&
        !hasLevels &&
        skillLevels && { scale: { kind: "levels" as const, ...skillLevels } }),
    });

  return (
    <>
      <SwitchSettingRow
        checked={isBySkill}
        disabled={pending}
        label={t({
          description:
            "[switch] A report card gives a level for each official skill, and no grade for the subject.",
          message: "Report cards by skill",
        })}
        onCheckedChange={turn}
      />
      {asking}
    </>
  );
}

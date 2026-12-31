"use client";

import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { LearnLevelLink } from "@zoonk/learn/shell/level-link";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { UserAvatarMenu } from "../components/account/user-avatar-menu";
import { useLearnerSite } from "../components/learn/learner-site";
import { Link } from "../i18n/navigation";
import { useBeltLabel } from "../lib/belt-label";

function LevelLink({ level }: { level: { color: BeltColor; level: number } }) {
  const belt = useBeltLabel(level.color);

  const { level: levelPage, stats } = useLearnerSite().places;

  return (
    levelPage && stats && <LearnLevelLink belt={belt} href={stats} level={level} link={Link} />
  );
}

export function LearnerBarEnd({ level }: Pick<LearnerSummary, "level">) {
  return (
    <>
      {level && <LevelLink level={level} />}
      <UserAvatarMenu />
    </>
  );
}

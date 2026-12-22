"use client";

import { LearnLevelLink, PendingLevel } from "@zoonk/learn/shell/level-link";
import { PendingAccountAvatar } from "@zoonk/learner-web/components/account/user-avatar";
import { UserAvatarMenu } from "@zoonk/learner-web/components/account/user-avatar-menu";
import { useLearnerSite } from "@zoonk/learner-web/components/learn/learner-site";
import { useFrameLearner } from "@zoonk/learner-web/components/learner/learner-seed-provider";
import { VisitorLook } from "@zoonk/learner-web/components/learner/visitor-look";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { useBeltLabel } from "@zoonk/learner-web/lib/belt-label";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { Suspense } from "react";

function LevelLink({ level }: { level: { color: BeltColor; level: number } }) {
  const belt = useBeltLabel(level.color);

  const { stats } = useLearnerSite().places;

  return stats && <LearnLevelLink belt={belt} href={stats} level={level} link={Link} />;
}

/** A learner's search is the tab bar's last item; a visitor's, with no tab bar, starts the bar. */
type BarEndProps = { visitor: React.ReactNode };

function PendingBarEnd({ visitor }: BarEndProps) {
  return (
    <>
      <VisitorLook>{visitor}</VisitorLook>
      <PendingLevel />
      <PendingAccountAvatar className="size-7" />
    </>
  );
}

function BarEnd({ visitor }: BarEndProps) {
  const learner = useFrameLearner();

  if (learner.status === "visitor") {
    return visitor;
  }

  if (learner.status !== "ready") {
    return <PendingBarEnd visitor={visitor} />;
  }

  const { level } = learner.summary;

  return (
    <>
      {level && <LevelLink level={level} />}
      <UserAvatarMenu />
    </>
  );
}

export function LearnBarEnd(props: BarEndProps) {
  return (
    <Suspense fallback={<PendingBarEnd {...props} />}>
      <BarEnd {...props} />
    </Suspense>
  );
}

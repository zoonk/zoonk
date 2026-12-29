"use client";

import { PendingLevel } from "@zoonk/learn/shell/pending-level";
import { Suspense } from "react";
import { PendingAccountAvatar } from "../components/account/pending-account-avatar";
import { useLearnerSite } from "../components/learn/learner-site";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { VisitorLook } from "../components/learner/visitor-look";
import { useLearnerParts } from "./learner-parts";

/** A learner's search is the tab bar's last item; a visitor's, with no tab bar, starts the bar. */
type BarEndProps = { visitor: React.ReactNode };

function PendingBarEnd({ visitor }: BarEndProps) {
  const { places } = useLearnerSite();

  return (
    <>
      <VisitorLook>{visitor}</VisitorLook>
      {places.level && <PendingLevel />}
      <PendingAccountAvatar className="size-7" />
    </>
  );
}

function BarEnd({ visitor }: BarEndProps) {
  const learner = useFrameLearner();
  const drawParts = useLearnerParts(learner);

  if (learner.status === "visitor") {
    return visitor;
  }

  if (learner.status !== "ready" || !drawParts) {
    return <PendingBarEnd visitor={visitor} />;
  }

  return drawParts((parts) => <parts.LearnerBarEnd level={learner.summary.level} />);
}

export function LearnBarEnd(props: BarEndProps) {
  return (
    <Suspense fallback={<PendingBarEnd {...props} />}>
      <BarEnd {...props} />
    </Suspense>
  );
}

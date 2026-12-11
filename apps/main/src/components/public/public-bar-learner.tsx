"use client";

import { PendingGoalMenu } from "@/app/[lang]/(app)/(learn)/_components/pending-goal-menu";
import { InheritedLearnMessages } from "@/i18n/learn-messages/learn-messages";
import { hasSessionHint } from "@/lib/learner/session-hint";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { withFullStyles } from "@zoonk/ui/page-styles/full-styles";
import { type ReactNode, Suspense, useEffect } from "react";

/** Public pages are mostly read by visitors, so a learner's menu and what it runs load only for a learner. */
const goalMenu = createOnDemand(withFullStyles(() => import("./public-bar-goal-menu")));

const avatarMenu = createOnDemand(
  withFullStyles(() => import("@/app/[lang]/(app)/(catalog)/_components/user-avatar-menu")),
);

export function PublicBarStart({ visitor }: { visitor: ReactNode }) {
  const learner = useLearnerSummary();

  const PublicBarGoalMenu = goalMenu.useModule({
    enabled: learner.status === "ready",
  })?.PublicBarGoalMenu;

  useEffect(() => {
    if (hasSessionHint()) {
      void goalMenu.load();
    }
  }, []);

  if (learner.status === "visitor") {
    return visitor;
  }

  if (learner.status !== "ready" || !PublicBarGoalMenu) {
    return <PendingGoalMenu visitor={visitor} />;
  }

  return (
    <Suspense fallback={<PendingGoalMenu visitor={visitor} />}>
      <PublicBarGoalMenu />
    </Suspense>
  );
}

function PublicAccountPlaceholder() {
  return (
    <span
      aria-hidden="true"
      className="bg-muted signed-in:block hidden size-7 shrink-0 rounded-full"
      data-slot="public-account-slot"
    />
  );
}

/**
 * Until the summary answers, a browser whose session hint says it holds a session shows a circle the
 * menu's size, so a learner never sees "Log in" and nothing moves when their avatar arrives.
 */
export function PublicBarAccount({ visitor }: { visitor: ReactNode }) {
  const learner = useLearnerSummary();

  const UserAvatarMenu = avatarMenu.useModule({
    enabled: learner.status === "ready",
  })?.UserAvatarMenu;

  if (UserAvatarMenu) {
    return (
      <Suspense fallback={<PublicAccountPlaceholder />}>
        <InheritedLearnMessages>
          <UserAvatarMenu includePublicLinks includeSearch />
        </InheritedLearnMessages>
      </Suspense>
    );
  }

  const known = learner.status === "visitor";

  return (
    <>
      <span className={cn("contents", !known && "signed-in:hidden")}>{visitor}</span>

      {!known && <PublicAccountPlaceholder />}
    </>
  );
}

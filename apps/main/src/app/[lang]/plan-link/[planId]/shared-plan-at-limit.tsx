"use client";

import { pauseGoal } from "@/app/[lang]/(app)/(learn)/_components/pause-goal";
import { Link, useRouter } from "@/i18n/navigation";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { type GoalRoom } from "@zoonk/learn/shell/goal-room";
import { GoalSlots, type SlotGoal } from "@zoonk/learn/shell/goal-slots";
import { useMakeRoom } from "@zoonk/learn/shell/make-room";
import { MakeRoomSheet } from "@zoonk/learn/shell/make-room-sheet";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useId, useTransition } from "react";
import { PlanLinkStartBar } from "./plan-link-start-bar";

/** The page reads again after each pause, and offers the plan's own start once it fits. */
function usePauseToMakeRoom() {
  const router = useRouter();

  return async ({ pauseGoalId }: { pauseGoalId?: string }): Promise<boolean> => {
    if (!pauseGoalId || !(await pauseGoal(pauseGoalId))) {
      return false;
    }

    router.refresh();
    return true;
  };
}

/**
 * A learner whose goals fill every slot sees them, and this plan as the dashed one that doesn't fit:
 * "Make room" pauses goals to start it, and Subscribe gives more slots.
 */
export function SharedPlanAtLimit({
  goalRoom,
  goals,
  planId,
  title,
}: {
  goalRoom: GoalRoom;
  goals: SlotGoal[];
  planId: string;
  title: string;
}) {
  const t = useExtracted();
  const titleId = useId();
  const [isPending, startTransition] = useTransition();

  const room = useMakeRoom({
    isStarting: isPending,
    onStartWaiting: usePauseToMakeRoom(),
    room: goalRoom,
    startTransition,
  });

  const plan = {
    displayName: title,
    id: planId,
    languageFlag: null,
    targetLanguage: null,
    targetRegion: null,
  };

  return (
    <PageSection
      aria-labelledby={titleId}
      className="mt-8 max-w-xl gap-4"
      data-slot="shared-plan-slots"
    >
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{t("Your goals")}</PageSectionTitle>
      </PageSectionHeader>

      <GoalSlots goals={goals} waiting={{ label: t("This plan"), name: title }} />

      <PlanLinkStartBar>
        <div className="flex w-full gap-3 sm:mt-4 sm:max-w-sm">
          <Link
            className={buttonVariants({ className: "flex-1", size: "lg", variant: "outline" })}
            href="/subscription"
          >
            {t("Subscribe")}
          </Link>
          <EnterButton
            className="flex-2"
            onClick={() => room.open({ ...plan, locked: false })}
            size="lg"
            type="button"
          >
            {t("Make room")}
          </EnterButton>
        </div>
      </PlanLinkStartBar>

      <MakeRoomSheet goalRoom={goalRoom} goals={goals} isStarting={isPending} room={room} />
    </PageSection>
  );
}

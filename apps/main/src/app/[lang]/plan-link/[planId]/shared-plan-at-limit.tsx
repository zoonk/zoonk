"use client";

import { setGoalStatusAction } from "@/app/[lang]/(app)/(learn)/_components/goal-status-action";
import { Link, useRouter } from "@/i18n/navigation";
import { answerHere, stayingHere } from "@/lib/session/tap-answer";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { GoalMark } from "@zoonk/learn/shell/goal-mark";
import { useMakeRoom } from "@zoonk/learn/shell/make-room";
import { MakeRoomSheet } from "@zoonk/learn/shell/make-room-sheet";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useTransition } from "react";
import { PlanLinkStartBar } from "./plan-link-start-bar";

type HeldGoal = {
  displayName: string;
  id: string;
  languageFlag: string | null;
  targetLanguage: string | null;
  targetRegion: string | null;
};

const SLOT_CLASS = "bg-muted grid size-14 place-items-center rounded-2xl";
const SLOT_MARK_CLASS = "h-auto w-6 bg-transparent text-lg ring-0";

function GoalSlot({
  dashed = false,
  goal,
  label,
}: {
  dashed?: boolean;
  goal: HeldGoal;
  label: string;
}) {
  return (
    <li className="flex min-w-0 flex-col items-center gap-2">
      <span
        className={cn(
          SLOT_CLASS,
          dashed && "border-muted-foreground/50 border-2 border-dashed bg-transparent",
        )}
      >
        <GoalMark className={SLOT_MARK_CLASS} goal={goal} />
      </span>
      <span
        className={cn(
          "max-w-full truncate text-sm",
          dashed ? "font-medium" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
    </li>
  );
}

/** Pausing a goal makes the room; the page then reads again and offers the plan's own start. */
function usePauseToMakeRoom() {
  const router = useRouter();

  return async ({ pauseGoalId }: { pauseGoalId?: string }): Promise<boolean> => {
    if (!pauseGoalId) {
      return false;
    }

    const answered = await answerHere(setGoalStatusAction(pauseGoalId, "paused"), stayingHere());

    if (typeof answered === "string" || answered.answer !== "saved") {
      return false;
    }

    router.refresh();
    return true;
  };
}

/**
 * A learner whose goals fill every slot sees them, and this plan as the dashed one that doesn't fit:
 * "Make room" pauses one to start it, and Subscribe gives more slots.
 */
export function SharedPlanAtLimit({
  goals,
  planId,
  title,
}: {
  goals: HeldGoal[];
  planId: string;
  title: string;
}) {
  const t = useExtracted();
  const titleId = useId();
  const [isPending, startTransition] = useTransition();

  const room = useMakeRoom({
    isStarting: isPending,
    onStartWaiting: usePauseToMakeRoom(),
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
        <PageSectionDetail className="font-mono tabular-nums">
          {t("{held} of {total}", { held: String(goals.length), total: String(goals.length) })}
        </PageSectionDetail>
      </PageSectionHeader>
      <p className="text-muted-foreground text-sm">
        {t("That's as many goals as you can study at once. Pause one to start this one.")}
      </p>

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-3">
        {goals.map((goal) => (
          <GoalSlot goal={goal} key={goal.id} label={goal.displayName} />
        ))}
        <GoalSlot dashed goal={plan} label={t("This plan")} />
      </ul>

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

      <MakeRoomSheet goals={goals} isStarting={isPending} room={room} />
    </PageSection>
  );
}

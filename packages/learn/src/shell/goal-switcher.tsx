"use client";

import { FINAL_STRETCH_DAYS } from "@zoonk/core/exams/final-stretch/final-stretch-rules";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { safeAsync } from "@zoonk/utils/error";
import { LayoutGridIcon, LightbulbIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DaysLeft } from "../_components/days-left";
import { LearnLink } from "../learn-link";
import { GoalCompanyName, GoalCountryName, GoalMark, NoGoalMark } from "./goal-mark";
import { type WaitingGoal, WaitingOption } from "./goal-menu-row";
import { type GoalRoom } from "./goal-room";
import { hasNothingToSwitch } from "./goal-switch-options";
import {
  SWITCHER_TRIGGER_CLASS,
  type SwitcherGoal,
  type SwitcherPlacement,
  SwitcherTrigger,
} from "./goal-switcher-trigger";
import { type WaitingStart, useMakeRoom } from "./make-room";
import { useGoalSwitch } from "./use-goal-switch";

export { useGoalSwitchPending, useGoalSwitchTransition } from "./use-goal-switch";

const makeRoomSheet = createOnDemand(() => import("./make-room-sheet"));

function useGoalLine(goal: SwitcherGoal): React.ReactNode {
  const t = useExtracted("goalSwitcher");
  const { daysLeft, kind, status, targetDateEstimated } = goal;

  if (status === "completed") {
    return t("Finished");
  }

  if (status === "paused") {
    return t({
      description: "[goal-tag] Status beside a paused goal in the goal picker.",
      message: "Paused",
    });
  }

  return kind === "exam" && daysLeft !== null && daysLeft <= FINAL_STRETCH_DAYS ? (
    <DaysLeft days={daysLeft} estimated={targetDateEstimated} />
  ) : null;
}

function GoalOption({ goal }: { goal: SwitcherGoal }) {
  const line = useGoalLine(goal);

  return (
    <DropdownMenuRadioItem closeOnClick value={goal.id}>
      <GoalMark goal={goal} />
      <span className="flex min-w-0 flex-col">
        <span>
          {goal.displayName}
          <GoalCountryName goal={goal} />
          <GoalCompanyName goal={goal} />
        </span>
        {line && (
          <span className="text-muted-foreground text-2xs font-mono tabular-nums">{line}</span>
        )}
      </span>
    </DropdownMenuRadioItem>
  );
}

function ExplanationOption({ goal, href }: { goal: SwitcherGoal; href: string }) {
  return (
    <DropdownMenuItem className="items-start" render={<LearnLink href={href} />}>
      <LineMarker aria-hidden="true">
        <LightbulbIcon className="text-muted-foreground size-4 shrink-0" />
      </LineMarker>
      <span className="min-w-0">{goal.displayName}</span>
    </DropdownMenuItem>
  );
}

function NoGoalLink({
  newGoalHref,
  placement,
}: {
  newGoalHref: string;
  placement: SwitcherPlacement;
}) {
  const t = useExtracted("goalSwitcher");

  return (
    <LearnLink className={SWITCHER_TRIGGER_CLASS[placement]} href={newGoalHref}>
      <span className="me-1.5 flex shrink-0">
        <NoGoalMark />
      </span>
      <span className="truncate">{t("New goal")}</span>
    </LearnLink>
  );
}

function groupGoals(goals: SwitcherGoal[]) {
  return {
    explanations: goals.filter((goal) => goal.kind === "explain"),
    followed: goals.filter((goal) => goal.kind !== "explain"),
  };
}

function ActiveGoalsMenu({
  goals,
  isPending,
  onSelect,
}: {
  goals: SwitcherGoal[];
  isPending: boolean;
  onSelect: (goalId: string) => void;
}) {
  const t = useExtracted("goalSwitcher");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button busy={isPending} size="lg" />}>
        {t("Your goals")}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72 max-w-[calc(100vw-2rem)]">
        <DropdownMenuRadioGroup onValueChange={onSelect} value="">
          {goals
            .filter((goal) => goal.status === "active")
            .map((goal) => (
              <GoalOption goal={goal} key={goal.id} />
            ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ExploreItem({ href }: { href?: string }) {
  const t = useExtracted("goalSwitcher");

  return (
    href && (
      <DropdownMenuItem render={<LearnLink href={href} />}>
        <LayoutGridIcon aria-hidden="true" className="text-muted-foreground" />
        {t("Explore courses")}
      </DropdownMenuItem>
    )
  );
}

export function GoalSwitcher({
  activeGoalId,
  activeOnly,
  explanationHref,
  exploreHref,
  goalRoom,
  goals,
  hasAccount,
  newGoalHref,
  onSelect,
  onStartWaiting,
  placement = "bar",
  title,
  waitingGoals,
}: {
  activeGoalId: string | null;
  activeOnly?: boolean;
  explanationHref: string;
  /** The courses to look through; without one, the menu offers none. */
  exploreHref?: string;
  /** Null when the plan has no limit of goals at once. */
  goalRoom: GoalRoom | null;
  goals: SwitcherGoal[];
  /** An account's locked waiting goal offers to pause a goal for it; a guest's goes to sign-up. */
  hasAccount: boolean;
  newGoalHref: string;
  /** Resolves to whether the goal is now the active one. */
  onSelect: (goalId: string) => Promise<boolean>;
  /**
   * Resolves to whether it saved: `pauseGoalId` is paused for the waiting goal when given, and the
   * goal starts once `goalRoom` needs no other pause.
   */
  onStartWaiting: (start: WaitingStart) => Promise<boolean>;
  placement?: SwitcherPlacement;
  /** What the menu's button shows in place of the goal, such as the company whose site it's on. */
  title?: React.ReactNode;
  waitingGoals: WaitingGoal[];
}) {
  const t = useExtracted("goalSwitcher");
  const startFailed = t("We couldn’t start this goal. Try again.");
  const { isPending, select, selectedId, startTransition } = useGoalSwitch(activeGoalId, onSelect);
  const { followed, explanations } = groupGoals(goals);

  const room = useMakeRoom({
    isStarting: isPending,
    onStartWaiting,
    room: goalRoom,
    startTransition,
  });

  const MakeRoomSheet = makeRoomSheet.useModule({ enabled: room.state !== null })?.MakeRoomSheet;
  const selected = followed.find((goal) => goal.id === selectedId);
  const hasGoalOptions = followed.length > 0 || waitingGoals.length > 0;
  const unselectedLabel = hasGoalOptions ? t("Your goals") : t("Quick explanations");

  if (hasNothingToSwitch({ goals, waitingGoals })) {
    return <NoGoalLink newGoalHref={newGoalHref} placement={placement} />;
  }

  /** The sheet opens once its code is here, so the closing menu never leaves nothing behind it. */
  const openMakeRoom = async (goal: WaitingGoal) => {
    if (await makeRoomSheet.load()) {
      room.open(goal);
    } else {
      showErrorToast(startFailed);
    }
  };

  if (activeOnly) {
    return <ActiveGoalsMenu goals={followed} isPending={isPending} onSelect={select} />;
  }

  return (
    <>
      <DropdownMenu
        onOpenChange={(open) => {
          if (open && hasAccount && waitingGoals.some((goal) => goal.locked)) {
            void makeRoomSheet.load();
          }
        }}
      >
        <SwitcherTrigger
          busy={isPending}
          goal={selected}
          placement={placement}
          title={title}
          unselectedLabel={unselectedLabel}
        />

        <DropdownMenuContent className="w-72 max-w-[calc(100vw-2rem)]">
          {hasGoalOptions && (
            <DropdownMenuGroup>
              <DropdownMenuLabel>{t("Your goals")}</DropdownMenuLabel>

              <DropdownMenuRadioGroup onValueChange={select} value={selected?.id ?? ""}>
                {followed.map((goal) => (
                  <GoalOption goal={goal} key={goal.id} />
                ))}
              </DropdownMenuRadioGroup>

              {waitingGoals.map((goal) => (
                <WaitingOption
                  goal={goal}
                  goalRoom={goalRoom}
                  isStarting={isPending}
                  key={goal.id}
                  onMakeRoom={hasAccount ? () => void openMakeRoom(goal) : null}
                  onStart={(waitingGoalId) =>
                    startTransition(async () => {
                      const { data: started } = await safeAsync(() =>
                        onStartWaiting({ waitingGoalId }),
                      );

                      if (!started) {
                        showErrorToast(startFailed);
                      }
                    })
                  }
                />
              ))}
            </DropdownMenuGroup>
          )}

          {explanations.length > 0 && (
            <DropdownMenuGroup>
              {hasGoalOptions && <DropdownMenuSeparator />}
              <DropdownMenuLabel>{t("Quick explanations")}</DropdownMenuLabel>

              {explanations.map((goal) => (
                <ExplanationOption
                  goal={goal}
                  href={`${explanationHref}/${goal.id}`}
                  key={goal.id}
                />
              ))}
            </DropdownMenuGroup>
          )}

          <DropdownMenuSeparator />

          <DropdownMenuItem render={<LearnLink href={newGoalHref} />}>
            <PlusIcon aria-hidden="true" className="text-muted-foreground" />
            {t("New goal")}
          </DropdownMenuItem>

          <ExploreItem href={exploreHref} />
        </DropdownMenuContent>
      </DropdownMenu>

      {MakeRoomSheet && (
        <MakeRoomSheet
          goalRoom={goalRoom}
          goals={followed.filter((goal) => goal.status === "active")}
          isStarting={isPending}
          room={room}
        />
      )}
    </>
  );
}

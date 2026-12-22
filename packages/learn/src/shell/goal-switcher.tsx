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
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { ChevronDownIcon, LayoutGridIcon, LightbulbIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DaysLeft } from "../_components/days-left";
import { LearnLink } from "../learn-link";
import { GoalCountryName, GoalMark, NoGoalMark } from "./goal-mark";
import { type GoalKind, type WaitingGoal, WaitingOption } from "./goal-menu-row";
import { type GoalRoom } from "./goal-room";
import { hasNothingToSwitch } from "./goal-switch-options";
import { type WaitingStart, useMakeRoom } from "./make-room";
import { useGoalSwitch } from "./use-goal-switch";

export { useGoalSwitchPending, useGoalSwitchTransition } from "./use-goal-switch";

const makeRoomSheet = createOnDemand(() => import("./make-room-sheet"));

type SwitcherGoal = {
  daysLeft: number | null;
  id: string;
  kind: GoalKind;
  languageFlag: string | null;
  status: "active" | "completed" | "paused";
  targetDateEstimated: boolean;
  targetLanguage: string | null;
  targetRegion: string | null;
  displayName: string;
};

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

/** The bar's trigger hangs 10px into the gutter like a highlighted row, so it may be that much wider than its slot. */
const TRIGGER_CLASS = {
  // The end's padding plus the chevron's blank side match the start's padding, so the fill is even by ink.
  bar: "hover:bg-muted aria-expanded:bg-muted data-held:bg-muted focus-visible:ring-ring/50 hit-area relative -ml-2.5 flex h-9 max-w-[calc(100%+0.625rem)] min-w-0 items-center gap-1 rounded-lg ps-2.5 pe-1.5 text-reading font-semibold outline-none focus-visible:ring-[3px]",
  sidebar:
    "hover:bg-muted/60 aria-expanded:bg-muted data-held:bg-muted focus-visible:ring-ring/50 hit-area relative flex h-8 w-full min-w-0 items-center gap-1 rounded-md ps-2 pe-0.5 text-compact font-semibold outline-none focus-visible:ring-[3px]",
} as const;

const TITLE_CLASS = {
  bar: "min-w-0 flex-1 truncate text-left",
  sidebar:
    "line-clamp-2 min-w-0 flex-1 text-left leading-4 tracking-tight text-balance wrap-anywhere",
} as const;

type SwitcherPlacement = keyof typeof TRIGGER_CLASS;

function NoGoalLink({
  newGoalHref,
  placement,
}: {
  newGoalHref: string;
  placement: SwitcherPlacement;
}) {
  const t = useExtracted("goalSwitcher");

  return (
    <LearnLink className={TRIGGER_CLASS[placement]} href={newGoalHref}>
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
        <DropdownMenuTrigger
          aria-busy={isPending}
          className={TRIGGER_CLASS[placement]}
          title={selected?.displayName}
        >
          {!title && selected && (
            <span className={cn("flex shrink-0", placement === "bar" && "me-2")}>
              <GoalMark goal={selected} />
            </span>
          )}
          <span className={TITLE_CLASS[placement]}>
            {title ?? selected?.displayName ?? unselectedLabel}
          </span>
          {/* After the title, so the trigger's name starts with the words on screen. */}
          {!title && selected && <GoalCountryName goal={selected} />}
          {title && <span className="sr-only">{`, ${unselectedLabel}`}</span>}
          {!title && selected && (
            <span className="sr-only">{t(", current goal. Switch goal")}</span>
          )}
          <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
        </DropdownMenuTrigger>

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

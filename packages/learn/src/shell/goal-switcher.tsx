"use client";

import { FINAL_STRETCH_DAYS } from "@zoonk/core/exams/final-stretch/final-stretch-rules";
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
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { ChevronDownIcon, LayoutGridIcon, LightbulbIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useOptimistic, useSyncExternalStore, useTransition } from "react";
import { DaysLeft } from "../_components/days-left";
import { LearnLink } from "../learn-link";
import { GoalCountryName, GoalMark, NoGoalMark } from "./goal-mark";
import { type GoalKind, type WaitingGoal, WaitingOption } from "./goal-menu-row";
import { hasNothingToSwitch } from "./goal-switch-options";
import { type OverGoalLimit, type WaitingStart, useMakeRoom } from "./make-room";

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

const goalSwitches = { listeners: new Set<() => void>(), pending: 0 };

function subscribeToGoalSwitches(listener: () => void): () => void {
  goalSwitches.listeners.add(listener);
  return () => goalSwitches.listeners.delete(listener);
}

function addGoalSwitch(change: 1 | -1) {
  goalSwitches.pending += change;

  for (const listener of goalSwitches.listeners) {
    listener();
  }
}

export function useGoalSwitchTransition() {
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!isPending) {
      return;
    }

    addGoalSwitch(1);
    return () => addGoalSwitch(-1);
  }, [isPending]);

  return [isPending, startTransition] as const;
}

/**
 * While a switch is on its way the page still shows the previous goal, so it dims: a tap on its
 * Continue would open that goal's session.
 */
export function useGoalSwitchPending(): boolean {
  return useSyncExternalStore(
    subscribeToGoalSwitches,
    () => goalSwitches.pending > 0,
    () => false,
  );
}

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
  sidebar: "line-clamp-2 min-w-0 flex-1 text-left leading-4 text-balance wrap-anywhere",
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

type GoalSwitcherProps = {
  activeGoalId: string | null;
  explanationHref: string;
  exploreHref: string;
  goals: SwitcherGoal[];
  /** An account's locked waiting goal offers to pause a goal for it; a guest's goes to sign-up. */
  hasAccount: boolean;
  newGoalHref: string;
  /** Resolves to whether the goal is now the active one. */
  onSelect: (goalId: string) => Promise<boolean>;
  /** Resolves to whether the waiting goal started, after pausing `pauseGoalId` for it when given. */
  onStartWaiting: (start: WaitingStart) => Promise<boolean>;
  overLimit: OverGoalLimit | null;
  placement?: SwitcherPlacement;
  waitingGoals: WaitingGoal[];
};

export function GoalSwitcher({
  activeGoalId,
  explanationHref,
  exploreHref,
  goals,
  hasAccount,
  newGoalHref,
  onSelect,
  onStartWaiting,
  overLimit,
  placement = "bar",
  waitingGoals,
}: GoalSwitcherProps) {
  const t = useExtracted("goalSwitcher");
  const switchFailed = t("We couldn't switch goals. Try again.");
  const startFailed = t("We couldn't start this goal. Try again.");
  const [isPending, startTransition] = useGoalSwitchTransition();
  const followed = goals.filter((goal) => goal.kind !== "explain");
  const explanations = goals.filter((goal) => goal.kind === "explain");
  const [selectedId, setSelectedId] = useOptimistic(activeGoalId);
  const room = useMakeRoom("swap", { isStarting: isPending, onStartWaiting, startTransition });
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

  const select = (goalId: string) => {
    if (goalId === selectedId) {
      return;
    }

    startTransition(async () => {
      setSelectedId(goalId);
      const { data: switched } = await safeAsync(() => untilNavigation(onSelect(goalId)));

      if (switched === LEFT) {
        return;
      }

      // Said in a toast: the menu has closed by then.
      if (!switched) {
        showErrorToast(switchFailed);
      }
    });
  };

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
          {selected && (
            <span className={cn("flex shrink-0", placement === "bar" ? "me-2" : "me-1")}>
              <GoalMark goal={selected} />
            </span>
          )}
          <span className={TITLE_CLASS[placement]}>{selected?.displayName ?? unselectedLabel}</span>
          {/* After the title, so the trigger's name starts with the words on screen. */}
          {selected && <GoalCountryName goal={selected} />}
          {selected && <span className="sr-only">{t(", current goal. Switch goal")}</span>}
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
                  isStarting={isPending}
                  key={goal.id}
                  overLimitLabel={overLimit?.label}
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

          <DropdownMenuItem render={<LearnLink href={exploreHref} />}>
            <LayoutGridIcon aria-hidden="true" className="text-muted-foreground" />
            {t("Explore courses")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {MakeRoomSheet && (
        <MakeRoomSheet
          goals={followed.filter((goal) => goal.status === "active")}
          isStarting={isPending}
          overLimit={overLimit}
          room={room}
        />
      )}
    </>
  );
}

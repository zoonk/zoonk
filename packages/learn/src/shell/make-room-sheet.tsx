"use client";

import { Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { PauseIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "../_components/list-group";
import { SheetHeader } from "../_components/sheet-header";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { GoalCountryName, GoalMark } from "./goal-mark";
import { type MakeRoom, type OverGoalLimit } from "./make-room";

type PausableGoal = {
  displayName: string;
  id: string;
  languageFlag: string | null;
  targetLanguage: string | null;
  targetRegion: string | null;
};

function PausableGoalRow({
  goal,
  isStarting,
  onPause,
  pausing,
}: {
  goal: PausableGoal;
  isStarting: boolean;
  onPause: () => void;
  pausing: boolean;
}) {
  const t = useExtracted("goalSwitcher");
  const id = useId();
  const nameId = `${id}-name`;
  const pauseId = `${id}-pause`;

  return (
    <ListRow className="items-center" role="listitem">
      <ListRowLeading>
        <GoalMark goal={goal} />
      </ListRowLeading>

      <ListRowContent>
        <ListRowTitle id={nameId}>
          {goal.displayName}
          <GoalCountryName goal={goal} />
        </ListRowTitle>
      </ListRowContent>

      <Button
        aria-labelledby={`${pauseId} ${nameId}`}
        busy={isStarting && pausing}
        disabled={isStarting && !pausing}
        icon={<PauseIcon aria-hidden="true" />}
        id={pauseId}
        onClick={onPause}
        size="sm"
        variant="outline"
      >
        {t("Pause")}
      </Button>
    </ListRow>
  );
}

export function MakeRoomSheet({
  goals,
  isStarting,
  overLimit,
  room,
}: {
  goals: PausableGoal[];
  isStarting: boolean;
  overLimit: OverGoalLimit | null;
  room: MakeRoom;
}) {
  const t = useExtracted("goalSwitcher");
  const common = useExtracted();
  const routes = useLearnRoutes();
  const { state } = room;

  if (!state) {
    return null;
  }

  const goal = state.waiting.displayName;
  const needsPlan = overLimit && room.action === "swap";

  return (
    <Drawer onOpenChange={(open) => !isStarting && room.setOpen(open)} open={state.open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Make room for {goal}", { goal })}</DrawerTitle>
          <DrawerDescription>
            {overLimit ? (
              <span className="mt-2 grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-2">
                <span>{t("Your goals")}</span>
                <span className="text-foreground text-end font-medium tabular-nums">
                  {overLimit.count}
                </span>
                <span>{common("Pause goal")}</span>
                <span className="text-foreground text-end font-medium tabular-nums">{`× ${overLimit.pauses}`}</span>
              </span>
            ) : (
              t("That's as many goals as you can study at once. Pause one to start this one.")
            )}
          </DrawerDescription>
        </SheetHeader>

        <DrawerContent className="flex flex-col gap-4 pt-2">
          {needsPlan ? (
            <LearnLink
              className={buttonVariants({ className: "sm:self-start", size: "lg" })}
              href={routes.journey}
              onClick={() => room.setOpen(false)}
            >
              {common("See plan")}
            </LearnLink>
          ) : (
            <ListGroup aria-label={t("Your goals")} role="list" variant="panel">
              {goals.map((pausable) => (
                <PausableGoalRow
                  goal={pausable}
                  isStarting={isStarting}
                  key={pausable.id}
                  onPause={() => room.pause(pausable.id)}
                  pausing={state.pausingId === pausable.id}
                />
              ))}
            </ListGroup>
          )}

          {state.failed && !isStarting && (
            <p className="text-destructive-text text-sm" role="alert">
              {t("We couldn't start this goal. Try again.")}
            </p>
          )}

          <div className="flex flex-col gap-2">
            {!needsPlan && (
              <p className="text-muted-foreground text-sm">
                {t({
                  description:
                    "Above the Subscribe button, when the learner can't start another goal. Never name the subscription plan: only the verb subscribe.",
                  message: "Or subscribe to study more goals at once.",
                })}
              </p>
            )}
            <LearnLink
              className={buttonVariants({
                className: "sm:self-start",
                size: "lg",
                variant: "outline",
              })}
              href={routes.upgrade}
              onClick={() => room.setOpen(false)}
            >
              {t("Subscribe")}
            </LearnLink>
          </div>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

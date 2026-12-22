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
import { useExtracted, useFormatter } from "next-intl";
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
import { type GoalCompany, GoalCompanyName, GoalCountryName, GoalMark } from "./goal-mark";
import { type GoalRoom } from "./goal-room";
import { type MakeRoom } from "./make-room";

type PausableGoal = {
  company: GoalCompany | null;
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
          <GoalCompanyName goal={goal} />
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

/** Why a new goal doesn't fit and how many goals to pause. */
function MakeRoomLine({ room }: { room: GoalRoom | null }) {
  const t = useExtracted("goalSwitcher");
  const format = useFormatter();

  if (!room || room.pauses === 1) {
    return t("That’s as many goals as you can study at once. Pause one to start this one.");
  }

  return t({
    description:
      "To a learner who studies more goals than the limit and wants to start one more. {limit} is the most goals at once, such as 3; {pauses} counts how many goals to pause first, always 2 or more, and never names one goal. “Start” is to begin studying the goal, not to create it.",
    message: "You can study up to {limit} goals at once. Pause {pauses} to start this one.",
    values: { limit: format.number(room.limit), pauses: format.number(room.pauses) },
  });
}

/**
 * The switcher's own namespace only: it also opens over public pages, which carry no other learn
 * messages.
 */
export function MakeRoomSheet({
  goals,
  goalRoom,
  isStarting,
  room,
}: {
  goals: PausableGoal[];
  goalRoom: GoalRoom | null;
  isStarting: boolean;
  room: MakeRoom;
}) {
  const t = useExtracted("goalSwitcher");
  const routes = useLearnRoutes();
  const { state } = room;

  if (!state) {
    return null;
  }

  const goal = state.waiting.displayName;

  return (
    <Drawer onOpenChange={(open) => !isStarting && room.setOpen(open)} open={state.open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Make room for {goal}", { goal })}</DrawerTitle>
          <DrawerDescription>
            <MakeRoomLine room={goalRoom} />
          </DrawerDescription>
        </SheetHeader>

        <DrawerContent className="flex flex-col gap-4 pt-2">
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

          {state.failed && !isStarting && (
            <p className="text-destructive-text text-sm" role="alert">
              {t("We couldn’t start this goal. Try again.")}
            </p>
          )}

          {routes.upgrade && (
            <div className="flex flex-col gap-2">
              <p className="text-muted-foreground text-sm">
                {t({
                  description:
                    "Above the Subscribe button, when the learner can't start another goal. Never name the subscription plan: only the verb subscribe.",
                  message: "Or subscribe to study more goals at once.",
                })}
              </p>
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
          )}
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

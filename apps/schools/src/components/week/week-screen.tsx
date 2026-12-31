"use client";

import {
  keepWeekAction,
  movePlanAction,
  savePlansAction,
  sendPlansAction,
} from "@/lib/plan-actions";
import { useChange } from "@/lib/use-change";
import { type Week, type WeekClass } from "@zoonk/core/schools/teaching/get-week";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { MoveIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PickTime } from "../plan/pick-time";
import { usePlanReasons } from "../plan/use-plan-reasons";
import { WeekGrid } from "./week-grid";
import { canMove, listToKeep, listToSend, takes, toPlaceKey } from "./week-parts";

/** A teacher's week, filled from the curriculum: open a class, move it, or keep it all with one press. */
export function WeekScreen({ week }: { week: Week }) {
  const t = useExtracted();
  const { change, pending } = useChange(usePlanReasons());
  const [dragged, setDragged] = useState<WeekClass | null>(null);
  const [isMoving, setIsMoving] = useState(false);
  const [moving, setMoving] = useState<WeekClass | null>(null);
  const { classes, schools, tracks } = week;
  const toKeep = listToKeep(week);
  const toSend = listToSend(week);
  const movingTrack = moving && tracks[moving.track];

  const move = ({ from, to }: { from: WeekClass; to: WeekClass }) => {
    const track = tracks[from.track];
    const place = { day: to.time.day, slot: to.time.slot };

    if (!track || !takes({ from, to })) {
      return;
    }

    if (from.planned) {
      const sessionId = from.planned.id;
      const [itemId = ""] = from.itemIds;
      change(() => movePlanAction({ itemId, sessionId, to: place }));
      return;
    }

    // A suggestion becomes a plan where it lands, and the others make room for it.
    change(() =>
      savePlansAction({
        classSubjectId: track.classSubjectId,
        gradeKey: track.isOneOfSeveral ? track.gradeKey : null,
        plans: [{ ...place, itemId: from.itemIds[0] ?? "", planId: from.suggestedPlanId }],
      }),
    );
  };

  const drop = (to: WeekClass) => {
    if (dragged) {
      move({ from: dragged, to });
    }

    setDragged(null);
  };

  const canMoveAny = classes.some((one) => canMove(one));
  const canKeep = toKeep.length + toSend.length > 0;

  const own = moving ? classes.filter((one) => takes({ from: moving, to: one })) : [];

  return (
    <>
      <WeekGrid
        dragged={dragged}
        onDrag={setDragged}
        onDrop={drop}
        onMove={isMoving ? setMoving : null}
        week={week}
      />
      {(canMoveAny || canKeep) && (
        <BottomBar>
          <BottomBarActions
            secondary={
              canMoveAny && (
                <Button
                  aria-pressed={isMoving}
                  icon={<MoveIcon aria-hidden="true" />}
                  onClick={() => setIsMoving(!isMoving)}
                  size="lg"
                  variant="outline"
                >
                  {isMoving
                    ? t({
                        description: "[button] Ends what a person was doing and closes it.",
                        message: "Done",
                      })
                    : t({
                        description:
                          "[button] Lets a teacher press a class of the week and give it another time.",
                        message: "Move a class",
                      })}
                </Button>
              )
            }
          >
            {!isMoving && toKeep.length > 0 && (
              <EnterButton busy={pending} onClick={() => change(() => keepWeekAction(toKeep))}>
                {t({
                  description: "[button] Plans every class suggested for a week.",
                  message: "Plan this week",
                })}
              </EnterButton>
            )}
            {!isMoving && toKeep.length === 0 && toSend.length > 0 && (
              <EnterButton busy={pending} onClick={() => change(() => sendPlansAction(toSend))}>
                {t({
                  description: "[button] Sends a plan to whoever reads them before class.",
                  message: "Send to be read",
                })}
              </EnterButton>
            )}
          </BottomBarActions>
        </BottomBar>
      )}
      {moving && movingTrack && (
        <PickTime
          canTrade={moving.planned !== null}
          current={moving.time}
          names={Object.fromEntries(
            own.flatMap(({ itemIds: [id], title }) => (id && title ? [[id, title]] : [])),
          )}
          onClose={() => setMoving(null)}
          onPick={(time) => {
            const to = own.find(
              (one) =>
                toPlaceKey(one) ===
                toPlaceKey({ time: { ...time, isOver: false }, track: one.track }),
            );

            setMoving(null);

            if (to) {
              move({ from: moving, to });
            }
          }}
          times={own.map(({ itemIds, planned, time }) => ({
            ...time,
            itemId: planned ? (itemIds[0] ?? null) : null,
          }))}
          title={moving.title ?? movingTrack.className}
          today={schools.find(({ id }) => id === movingTrack.schoolId)?.today ?? week.from}
        />
      )}
    </>
  );
}

"use client";

import {
  keepWeekAction,
  movePlanAction,
  savePlansAction,
  sendPlansAction,
} from "@/lib/plan-actions";
import { useChange } from "@/lib/use-change";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type Week, type WeekClass } from "@zoonk/core/schools/teaching/get-week";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PickTime } from "../plan/pick-time";
import { usePlanReasons } from "../plan/use-plan-reasons";
import { WeekDays } from "./week-days";
import { WeekGrid } from "./week-grid";
import { isShown, listToKeep, listToSend, takes, toPlaceKey } from "./week-parts";

/** How far through what each class's curriculum asks of the year. */
function YearProgress({
  progress,
  schools,
  tracks,
}: Pick<Week, "progress" | "schools" | "tracks">) {
  const t = useExtracted();
  const locale = useAppLocale();

  const shown = tracks.flatMap((track, index) => {
    const own = progress[index];
    return own && own.of > 0 ? [{ ...own, track }] : [];
  });

  if (shown.length === 0) {
    return null;
  }

  return (
    <PageSection className="max-w-xl gap-4">
      <PageSectionTitle>{t("This year")}</PageSectionTitle>
      <ul className="flex flex-col gap-4">
        {shown.map(({ of, taught, track }) => {
          const languages = schools.find(({ id }) => id === track.schoolId)?.languages ?? [];

          return (
            <li
              className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-4 text-sm"
              key={`${track.classSubjectId}:${track.gradeKey}`}
            >
              <span className="truncate">
                {`${track.className}, ${readName({ language: locale, languages, name: track.subjectName })}`}
              </span>
              <Meter>
                <MeterFill className="bg-success" share={taught / of} />
              </Meter>
              <span className="text-muted-foreground min-w-12 text-end font-mono text-xs tabular-nums">
                {t({
                  description: "How much of a year's topics was taught, such as 21 of 34.",
                  message: "{taught, number} of {of, number}",
                  values: { of, taught },
                })}
              </span>
            </li>
          );
        })}
      </ul>
    </PageSection>
  );
}

/** A teacher's week, filled from the curriculum: open a class, move it, or keep it all with one press. */
export function WeekScreen({ week }: { week: Week }) {
  const t = useExtracted();
  const { change, pending } = useChange(usePlanReasons());
  const [dragged, setDragged] = useState<WeekClass | null>(null);
  const [moving, setMoving] = useState<WeekClass | null>(null);
  const { schools, tracks } = week;
  const classes = week.classes.filter((one) => isShown(one));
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

  const cards = {
    classes,
    dragged,
    onDrag: setDragged,
    onDrop: (to: WeekClass) => {
      if (dragged) {
        move({ from: dragged, to });
      }

      setDragged(null);
    },
    onMove: setMoving,
    tracks,
    week,
  };

  const own = moving ? classes.filter((one) => takes({ from: moving, to: one })) : [];

  return (
    <>
      <WeekGrid {...cards} />
      <WeekDays {...cards} />
      <YearProgress progress={week.progress} schools={schools} tracks={tracks} />
      {toKeep.length + toSend.length > 0 && (
        <BottomBar>
          <BottomBarActions>
            {toKeep.length > 0 ? (
              <EnterButton busy={pending} onClick={() => change(() => keepWeekAction(toKeep))}>
                {t({
                  description: "[button] Plans every class suggested for a week.",
                  message: "Keep this week",
                })}
              </EnterButton>
            ) : (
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

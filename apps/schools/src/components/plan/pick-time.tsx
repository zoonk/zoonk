"use client";

import { showNearDay } from "@/lib/school-clock";
import { type PlanClass } from "@zoonk/core/schools/teaching/see-plan";
import {
  ListGroup,
  ListRowBody,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { formatClockTime } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

type Time = PlanClass["times"][number];

/** "Thursday at 9:00", or the day alone for a class nobody gave a time. */
export function useTimeName(today: string) {
  const t = useExtracted();
  const locale = useAppLocale();

  return ({ day, starts }: { day: string; starts: string | null }) => {
    const shown = showNearDay({ day, locale, today });

    return starts
      ? t({
          description:
            "[date-and-time] A day and the time a class starts, such as Thursday at 9:00.",
          message: "{day} at {time}",
          values: { day: shown, time: formatClockTime({ locale, time: starts }) },
        })
      : shown;
  };
}

function TimeRow({
  isTaken,
  name,
  onPick,
  taken,
}: {
  isTaken: boolean;
  name: string;
  onPick: () => void;
  /** What's already planned there. */
  taken: string | null;
}) {
  return (
    <li>
      <ListRowButton chevron={false} disabled={isTaken} onClick={onPick}>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="first-letter:uppercase">{name}</ListRowTitle>
          </ListRowContent>
          {taken && <ListRowTrailing className="font-sans">{taken}</ListRowTrailing>}
        </ListRowBody>
      </ListRowButton>
    </li>
  );
}

/** The class's own next times. One that's taken says with what, and trades places when that's allowed. */
export function PickTime({
  canTrade,
  current,
  names,
  onClose,
  onPick,
  times,
  title,
  today,
}: {
  /** Whether a plan that's already there can come to this one's time. */
  canTrade: boolean;
  current: { day: string; slot: number } | null;
  names: Record<string, string>;
  onClose: () => void;
  onPick: (time: Time) => void;
  times: readonly Time[];
  title: string;
  today: string;
}) {
  const t = useExtracted();
  const nameTime = useTimeName(today);

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-1 pb-4">
          <ListGroup as="ul">
            {times
              .filter(({ day, slot }) => day !== current?.day || slot !== current.slot)
              .map((time) => (
                <TimeRow
                  isTaken={time.itemId !== null && !canTrade}
                  key={`${time.day}:${time.slot}`}
                  name={nameTime(time)}
                  onPick={() => onPick(time)}
                  taken={time.itemId && (names[time.itemId] ?? t("Another plan"))}
                />
              ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

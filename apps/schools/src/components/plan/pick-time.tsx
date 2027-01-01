"use client";

import { showNearDay } from "@/lib/school-clock";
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
import { ArrowLeftRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type PlanTime } from "./plan-parts";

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

/** An empty time says nothing, and a busy one says with what. */
function TimeRow({
  canTrade,
  name,
  onPick,
  taken,
}: {
  canTrade: boolean;
  name: string;
  onPick: () => void;
  taken: string | null;
}) {
  return (
    <li>
      <ListRowButton chevron={false} disabled={taken !== null && !canTrade} onClick={onPick}>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="first-letter:uppercase">{name}</ListRowTitle>
          </ListRowContent>
          {taken && (
            <ListRowTrailing className="font-sans">
              {taken}
              {canTrade && <ArrowLeftRightIcon aria-hidden="true" className="size-4" />}
            </ListRowTrailing>
          )}
        </ListRowBody>
      </ListRowButton>
    </li>
  );
}

/** The class's own next times. One that's taken says with what, and trades places with it. */
export function PickTime({
  canTrade = true,
  current,
  names,
  onClose,
  onPick,
  times,
  today,
}: {
  /** Whether what's on a taken time can come to this one's. */
  canTrade?: boolean;
  current: { day: string; slot: number };
  names: Record<string, string>;
  onClose: () => void;
  onPick: (time: PlanTime) => void;
  times: readonly PlanTime[];
  today: string;
}) {
  const t = useExtracted();
  const nameTime = useTimeName(today);

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "[title] Which day and hour a class has a topic.",
              message: "When?",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-1 pb-4">
          <ListGroup as="ul">
            {times
              .filter(({ day, slot }) => day !== current.day || slot !== current.slot)
              .map((time) => (
                <TimeRow
                  canTrade={canTrade}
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

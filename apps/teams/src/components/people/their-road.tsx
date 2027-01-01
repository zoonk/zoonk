"use client";

import { useDayWords, useDueWords } from "@/components/given/day";
import { DoneStops } from "@/components/look/done-stops";
import { MonthFlag, MonthRoad, MonthStop, type MonthStopState } from "@/components/look/month-road";
import { PracticeFace } from "@/components/look/practice-face";
import { SettleCard } from "@/components/look/settle-card";
import { toFacePerson } from "@/components/look/to-face-person";
import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";
import { type seeFirstMonth } from "@zoonk/core/teams/path/see-first-month";
import { type FacePerson, PersonFace } from "@zoonk/learn/_components/person-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { Drawer, DrawerFooter, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { AnswerStop } from "./answer-stop";
import { type OpenStop, findMyStop, findStopBy } from "./their-stops";

type Month = z.output<typeof seeFirstMonth.output>;

const STOP_FACE = "72%";

/** For what has no picture of its own. */
const STICKER: Readonly<Record<ShownMonthItem["kind"], StickerName>> = {
  do: "sticky note",
  learn: "open book",
  meet: "speech bubble",
  practice: "speech bubble",
  say: "hand",
};

/** A practice and a talk are drawn by whom they're with, and what's done before day one by who does it. */
function toStopFace({ day, kind, person, who }: ShownMonthItem): React.ReactNode {
  if (person) {
    return <PracticeFace person={person} size={STOP_FACE} />;
  }

  return who && (kind === "meet" || day === 0) ? (
    <PersonFace isNamed person={toFacePerson(who)} size={STOP_FACE} />
  ) : null;
}

function useWhen(today: Date): (item: ShownMonthItem) => string | undefined {
  const locale = useAppLocale();
  const toDay = useDayWords(today);
  const toDue = useDueWords(today);

  return ({ at, doneOn, dueOn }) => {
    if (doneOn) {
      return toDay(doneOn);
    }

    if (!dueOn) {
      return;
    }

    // The hour of a day that went by isn't one for today.
    const hour = at && dueOn >= today && formatTimeOfDay({ locale, time: at });
    return [toDue(dueOn), hour].filter(Boolean).join(" ");
  };
}

function StopSheet({
  company,
  onClose,
  stop,
  today,
}: {
  company: string;
  onClose: () => void;
  stop: OpenStop;
  today: Date;
}) {
  const { title, who } = stop.item;
  const when = useWhen(today)(stop.item);
  const under = [who && getFirstName(who.name), when].filter(Boolean).join(" · ");

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        {under && <p className="text-muted-foreground px-6 pb-6 text-sm">{under}</p>}
        <DrawerFooter>
          <AnswerStop company={company} onDone={onClose} stop={stop} today={today} />
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

function getState(item: ShownMonthItem, next: ShownMonthItem | undefined): MonthStopState {
  if (item.doneOn) {
    return "done";
  }

  return item === next ? "next" : "ahead";
}

/** Somebody's first month, for whoever leads them: what waits for whoever reads, then the rest of the road to its last day. */
export function TheirRoad({
  company,
  face,
  month: { items, lastDay, me, today },
}: {
  company: string;
  month: Month;
  /** Theirs, whose month it is. */
  face: FacePerson;
}) {
  const t = useExtracted();
  const whenOf = useWhen(today);
  const toDue = useDueWords(today);
  const [open, setOpen] = useState<OpenStop | null>(null);
  const mine = findMyStop({ items, me, today });
  const next = items.find(({ doneOn }) => !doneOn);
  const done = items.filter(({ doneOn }) => doneOn);

  const toStop = (item: ShownMonthItem) => {
    const by = findStopBy({ item, items, me });

    return (
      <MonthStop
        art={toStopFace(item)}
        day={whenOf(item)}
        key={item.workId}
        open={by ? { onClick: () => setOpen({ by, item }) } : undefined}
        picture={item.picture ?? getSticker(STICKER[item.kind])}
        state={getState(item, next)}
        title={item.title}
      />
    );
  };

  return (
    <>
      {mine && (
        <SettleCard
          picture={<PersonFace isNamed person={face} size={56} />}
          title={mine.item.title}
          line={whenOf(mine.item)}
        >
          <AnswerStop company={company} stop={mine} today={today} />
        </SettleCard>
      )}
      <MonthRoad
        aria-label={t({
          description: "A new person's first weeks at work.",
          message: "First month",
        })}
        isStill
      >
        <DoneStops count={done.length}>{done.map((item) => toStop(item))}</DoneStops>
        {items.filter((item) => !item.doneOn && item !== mine?.item).map((item) => toStop(item))}
        <MonthFlag
          day={toDue(lastDay)}
          isReached={!next}
          title={t({ description: "A new person's first weeks at work.", message: "First month" })}
        />
      </MonthRoad>
      {open && (
        <StopSheet company={company} onClose={() => setOpen(null)} stop={open} today={today} />
      )}
    </>
  );
}

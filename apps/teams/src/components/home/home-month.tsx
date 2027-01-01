import { useDayWords, useDueWords } from "@/components/given/day";
import { DoneStops } from "@/components/look/done-stops";
import { MonthFlag, MonthRoad, MonthStop } from "@/components/look/month-road";
import { toFacePerson } from "@/components/look/to-face-person";
import { findNextStop } from "@zoonk/core/teams/today/find-next-stop";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";
import { type z } from "zod";

type Month = NonNullable<z.output<typeof seeToday.output>["month"]>;

/**
 * Their whole first month, to the day it's over. The stop they're at is the first thing that waits over it, so it isn't
 * here again. What only their lead says is on it with nothing to press.
 */
export function HomeMonth({ month, today }: { month: Month; today: Date }) {
  const t = useExtracted();
  const toDay = useDayWords(today);
  const toDue = useDueWords(today);
  const { items } = month;
  const next = findNextStop(month);
  const done = items.filter(({ doneOn }) => doneOn);
  const last = items.at(-1)?.dueOn;

  const name = t({
    description: "Where the road of a new person's first month at a company ends, at a flag.",
    message: "Your first month",
  });

  const toStop = ({ doneOn, dueOn, kind, picture, title, who, workId }: Month["items"][number]) => (
    <MonthStop
      art={who && <PersonFace isNamed person={toFacePerson(who)} size="72%" />}
      day={(doneOn && toDay(doneOn)) ?? (dueOn ? toDue(dueOn) : undefined)}
      key={workId}
      picture={picture ?? (kind === "learn" ? null : getSticker("sticky note"))}
      state={doneOn ? "done" : "ahead"}
      title={title}
    />
  );

  return (
    <MonthRoad aria-label={name} isStill>
      <DoneStops count={done.length}>{done.map((item) => toStop(item))}</DoneStops>
      {items.filter((item) => !item.doneOn && item !== next).map((item) => toStop(item))}
      <MonthFlag
        day={last ? toDue(last) : undefined}
        isReached={items.every(({ doneOn }) => doneOn !== null)}
        title={name}
      />
    </MonthRoad>
  );
}

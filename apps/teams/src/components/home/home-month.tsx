import { useDayWords, useDueWords } from "@/components/given/day";
import { MonthFlag, MonthRoad, MonthStop } from "@/components/look/month-road";
import { toFacePerson } from "@/components/look/to-face-person";
import { findNextStop } from "@zoonk/core/teams/today/find-next-stop";
import { type seeToday } from "@zoonk/core/teams/today/see-today";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { KeepNextInSight } from "./keep-next-in-sight";

type Month = NonNullable<z.output<typeof seeToday.output>["month"]>;

function toStopState(item: Month["items"][number], next: Month["items"][number] | null) {
  if (item.doneOn) {
    return "done";
  }

  return item === next ? "next" : "ahead";
}

/** Their whole first month, to the day it's over. What only their lead says is on it with nothing to press. */
export function HomeMonth({ month, today }: { month: Month; today: Date }) {
  const t = useExtracted();
  const toDay = useDayWords(today);
  const toDue = useDueWords(today);
  const { items } = month;
  const next = findNextStop(month);
  const last = items.at(-1)?.dueOn;

  return (
    <KeepNextInSight>
      <MonthRoad>
        {items.map((item) => (
          <MonthStop
            art={item.who && <PersonFace isNamed person={toFacePerson(item.who)} size="72%" />}
            day={
              (item.doneOn && toDay(item.doneOn)) ?? (item.dueOn ? toDue(item.dueOn) : undefined)
            }
            key={item.workId}
            picture={item.picture ?? (item.kind === "learn" ? null : getSticker("sticky note"))}
            state={toStopState(item, next)}
            title={item.title}
          />
        ))}
        <MonthFlag
          day={last ? toDue(last) : undefined}
          isReached={items.every(({ doneOn }) => doneOn !== null)}
          title={t({
            description:
              "Where the road of a new person's first month at a company ends, at a flag.",
            message: "Your first month",
          })}
        />
      </MonthRoad>
    </KeepNextInSight>
  );
}

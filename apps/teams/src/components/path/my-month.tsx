import { Day } from "@/components/given/day";
import { StateMark } from "@/components/results/state-mark";
import { type seeMyMonth } from "@zoonk/core/teams/path/my-month";
import { ListRowTrailing } from "@zoonk/learn/_components/list-group";
import { type z } from "zod";
import { MonthRowWords } from "./month-row-words";
import { toState } from "./month-state";
import { PathParts } from "./path-parts";

export function MyMonth({ items, today }: z.output<typeof seeMyMonth.output>) {
  return (
    <PathParts
      rows={items.map((item) => ({
        content: (
          <>
            <MonthRowWords item={item} />
            <ListRowTrailing>
              {!item.doneOn && item.dueOn && item.dueOn >= today && (
                <Day day={item.dueOn} today={today} />
              )}
              <StateMark state={toState(item)} />
            </ListRowTrailing>
          </>
        ),
        day: item.day,
        id: item.workId,
      }))}
    />
  );
}

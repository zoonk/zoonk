import { Day } from "@/components/given/day";
import { StateMark } from "@/components/results/state-mark";
import { type seeMyMonth } from "@zoonk/core/teams/path/my-month";
import { PATH_PARTS, partOfDay } from "@zoonk/core/teams/path/path-parts";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { type z } from "zod";
import { MonthIcon } from "./month-icon";
import { toState } from "./month-state";
import { usePartNames } from "./part-names";
import { useWhoWords } from "./who-words";

/** Everything in somebody's own first month, on its day: what's done and what comes. */
export function MyMonth({ items, today }: z.output<typeof seeMyMonth.output>) {
  const nameOf = usePartNames();
  const wordsOf = useWhoWords();
  const byPart = Map.groupBy(items, ({ day }) => partOfDay(day));

  return PATH_PARTS.filter((part) => byPart.has(part)).map((part) => (
    <PageSection key={part}>
      <PageSectionTitle>{nameOf[part]}</PageSectionTitle>
      <ListGroup>
        {(byPart.get(part) ?? []).map((item) => {
          const words = wordsOf(item);

          return (
            <ListRow className="items-center" key={item.workId}>
              <ListRowIcon>
                <MonthIcon {...item} />
              </ListRowIcon>
              <ListRowContent className={words ? "py-2.5" : undefined}>
                <ListRowTitle>{item.title}</ListRowTitle>
                {words && <ListRowDescription>{words}</ListRowDescription>}
              </ListRowContent>
              <ListRowTrailing>
                {!item.doneOn && item.dueOn && item.dueOn >= today && (
                  <Day day={item.dueOn} today={today} />
                )}
                <StateMark state={toState(item)} />
              </ListRowTrailing>
            </ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  ));
}

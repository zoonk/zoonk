import { type ShownMonthItem } from "@zoonk/core/teams/path/month-contract";
import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { MonthIcon } from "./month-icon";
import { useWhoWords } from "./who-words";

/** What something in a new person's own month is, and with whom. */
export function MonthRowWords({ item }: { item: ShownMonthItem }) {
  const wordsOf = useWhoWords();
  const words = wordsOf(item);

  return (
    <>
      <ListRowIcon>
        <MonthIcon {...item} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{item.title}</ListRowTitle>
        {words && <ListRowDescription>{words}</ListRowDescription>}
      </ListRowContent>
    </>
  );
}

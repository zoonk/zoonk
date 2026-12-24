import {
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { MonthIcon } from "./month-icon";
import { type PathRow, isPicked, useRowTitle, useRowWho } from "./row-words";

export function PathRowWords({ row }: { row: Omit<PathRow, "id"> }) {
  const t = useExtracted();
  const titleOf = useRowTitle();
  const whoOf = useRowWho();
  const { isRequired, lessons, thing } = row;
  const who = whoOf(row);

  return (
    <>
      <ListRowIcon>
        <MonthIcon day={thing.day} isRequired={isRequired} kind={thing.kind} />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className={cn(!isPicked(row) && "text-muted-foreground")}>
          {titleOf(row)}
        </ListRowTitle>
        {who && <ListRowDescription>{who}</ListRowDescription>}
      </ListRowContent>
      {lessons ? (
        <ListRowTrailing>
          {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
        </ListRowTrailing>
      ) : null}
    </>
  );
}

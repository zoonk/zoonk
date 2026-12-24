import { type SeenProposal } from "@/components/approve/proposal";
import { NowTitle } from "@/components/given/now-card";
import { PATH_PARTS, partOfDay } from "@zoonk/core/teams/path/path-parts";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { MonthIcon } from "./month-icon";
import { usePartNames } from "./part-names";
import { useRowEnd, useRowTitle } from "./row-words";

/** A first month an AI asks for, whole, before anybody says yes to it. */
export function ProposedPath({
  path: { rows, title },
}: {
  path: NonNullable<SeenProposal["path"]>;
}) {
  const nameOf = usePartNames();
  const titleOf = useRowTitle();
  const endOf = useRowEnd();
  const byPart = Map.groupBy(rows, ({ thing }) => partOfDay(thing.day));

  return (
    <>
      <NowTitle>{title}</NowTitle>
      {PATH_PARTS.filter((part) => byPart.has(part)).map((part) => (
        <PageSection key={part}>
          <PageSectionTitle>{nameOf[part]}</PageSectionTitle>
          <ListGroup>
            {(byPart.get(part) ?? []).map((row, index) => (
              // oxlint-disable-next-line react/no-array-index-key -- what was asked for never reorders
              <ListRow className="items-center" key={index}>
                <ListRowIcon>
                  <MonthIcon
                    day={row.thing.day}
                    isRequired={row.isRequired}
                    kind={row.thing.kind}
                  />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{titleOf(row)}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing className="font-sans">{endOf(row)}</ListRowTrailing>
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      ))}
    </>
  );
}

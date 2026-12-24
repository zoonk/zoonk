import { type SeenProposal } from "@/components/approve/proposal";
import { NowTitle } from "@/components/given/now-card";
import { PATH_PARTS, partOfDay } from "@zoonk/core/teams/path/path-parts";
import { ListGroup, ListRow } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { usePartNames } from "./part-names";
import { PathRowWords } from "./path-row-words";

export function ProposedPath({
  path: { rows, title },
}: {
  path: NonNullable<SeenProposal["path"]>;
}) {
  const nameOf = usePartNames();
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
                <PathRowWords row={row} />
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      ))}
    </>
  );
}

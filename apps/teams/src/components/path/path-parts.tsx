import { PATH_PARTS, partOfDay } from "@zoonk/core/teams/path/path-parts";
import { ListGroup, ListRow } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { usePartNames } from "./part-names";

/** A first month as a list to read, without the parts that hold nothing. */
export function PathParts({
  rows,
}: {
  rows: readonly { content: React.ReactNode; day: number; id: string }[];
}) {
  const nameOf = usePartNames();
  const byPart = Map.groupBy(rows, ({ day }) => partOfDay(day));

  return PATH_PARTS.filter((part) => byPart.has(part)).map((part) => (
    <PageSection key={part}>
      <PageSectionTitle>{nameOf[part]}</PageSectionTitle>
      <ListGroup>
        {(byPart.get(part) ?? []).map(({ content, id }) => (
          <ListRow className="items-center" key={id}>
            {content}
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  ));
}

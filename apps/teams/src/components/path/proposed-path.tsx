import { type SeenProposal } from "@/components/approve/proposal";
import { NowTitle } from "@/components/given/now-card";
import { PathParts } from "./path-parts";
import { PathRowWords } from "./path-row-words";

export function ProposedPath({
  path: { rows, title },
}: {
  path: NonNullable<SeenProposal["path"]>;
}) {
  return (
    <>
      <NowTitle>{title}</NowTitle>
      <PathParts
        rows={rows.map((row, index) => ({
          content: <PathRowWords row={row} />,
          day: row.thing.day,
          id: String(index),
        }))}
      />
    </>
  );
}

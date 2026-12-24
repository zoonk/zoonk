"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate, useFormatMomentTime } from "@zoonk/learn/_utils/iso-date";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";

type Row = { at: Date; id: string; what: string; who: string };

export function HistoryRows({ rows }: { rows: Row[] }) {
  const formatDate = useFormatMomentDate();
  const formatTime = useFormatMomentTime();

  return (
    <ListGroup>
      {rows.map(({ at, id, what, who }) => (
        <ListRow key={id}>
          <ListRowLeading>
            <PersonAvatar person={{ name: who }} size="default" />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{what}</ListRowTitle>
            <ListRowDescription>{who}</ListRowDescription>
          </ListRowContent>
          <ListRowTrailing>{`${formatDate(at)}, ${formatTime(at)}`}</ListRowTrailing>
        </ListRow>
      ))}
    </ListGroup>
  );
}

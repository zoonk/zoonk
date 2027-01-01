"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate, useFormatMomentTime } from "@zoonk/learn/_utils/iso-date";

type Row = { at: Date; id: string; what: string; who: string };

export function HistoryRows({ rows }: { rows: Row[] }) {
  const formatDate = useFormatMomentDate();
  const formatTime = useFormatMomentTime();

  return (
    <ListGroup>
      {rows.map(({ at, id, what, who }) => (
        <ListRow key={id}>
          <ListRowContent>
            <ListRowTitle>{what}</ListRowTitle>
            <ListRowDescription>{`${who}, ${formatDate(at)}, ${formatTime(at)}`}</ListRowDescription>
          </ListRowContent>
        </ListRow>
      ))}
    </ListGroup>
  );
}

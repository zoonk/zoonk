"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate, useFormatMomentTime } from "@zoonk/learn/_utils/iso-date";
import { ValueRow } from "./value-row";

type Row = { at: Date; id: string; what: string; who: string };

export function HistoryRows({ rows }: { rows: Row[] }) {
  const formatDate = useFormatMomentDate();
  const formatTime = useFormatMomentTime();

  return [...Map.groupBy(rows, ({ at }) => formatDate(at))].map(([day, those]) => (
    <PageSection key={day}>
      <PageSectionTitle>{day}</PageSectionTitle>
      <ListGroup>
        {those.map(({ at, id, what, who }) => (
          <ValueRow className="font-sans" key={id} name={what}>
            {`${who}, ${formatTime(at)}`}
          </ValueRow>
        ))}
      </ListGroup>
    </PageSection>
  ));
}

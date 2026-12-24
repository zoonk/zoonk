"use client";

import { useAreaNames } from "@/components/roles/use-area-names";
import { SCHOOL_AREAS, type SchoolArea } from "@zoonk/core/schools/access/areas";
import { type seeHistory } from "@zoonk/core/schools/history/see-history";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { formatTimeOfDay } from "@zoonk/utils/date-format";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { EyeIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useHistoryWords } from "./use-history-words";

type HistoryRow = z.output<typeof seeHistory.output>["rows"][number];

const HOUR_AT = "YYYY-MM-DDT".length;

function isArea(area: string): area is SchoolArea {
  return area in SCHOOL_AREAS;
}

/** What was there, struck, and what's there now. */
function Changes({ changes }: Pick<HistoryRow, "changes">) {
  return changes.map(({ after, before }) => (
    <span className="font-mono text-xs wrap-anywhere" key={`${before} ${after}`}>
      {before && <del className="text-muted-foreground">{before}</del>} {after}
    </span>
  ));
}

/** 24-hour, on the school's clock and never the reader's. */
function getTimeOfDay(at: string, timeZone: string): string {
  const date = new Date(at);
  const local = new Date(date.getTime() + getTimeZoneOffsetMs({ date, timeZone }));
  return local.toISOString().slice(HOUR_AT, HOUR_AT + "HH:MM".length);
}

function Row({
  marks,
  row: { action, actorName, area, at, capability, changes, className, personName },
  school,
  timeZone,
}: {
  marks: string;
  row: HistoryRow;
  school: string;
  timeZone: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const areas = useAreaNames(marks);
  const words = useHistoryWords();
  const Icon = action === "change" ? PencilIcon : EyeIcon;
  const what = words[capability] ?? (isArea(area) ? areas[area] : area);

  return (
    <ListRow className="items-center">
      <ListRowLeading>
        <span className="bg-muted flex size-8 items-center justify-center rounded-full">
          <Icon aria-hidden="true" className="size-4" />
          <span className="sr-only">{action === "change" ? t("Changed") : t("Opened")}</span>
        </span>
      </ListRowLeading>
      <ListRowContent className="py-2.5">
        <ListRowTitle className="flex flex-wrap items-center gap-x-3">
          {[personName ?? className ?? school, what].join(" · ")}
          <Changes changes={changes} />
        </ListRowTitle>
        <ListRowDescription>
          {actorName || t({ description: "Done by the app's own rules.", message: "By itself" })}
        </ListRowDescription>
      </ListRowContent>
      <ListRowTrailing>
        <time dateTime={at}>{formatTimeOfDay({ locale, time: getTimeOfDay(at, timeZone) })}</time>
      </ListRowTrailing>
    </ListRow>
  );
}

/** Newest first, by the school's own days and clock. An eye opened it, a pencil changed it. */
export function HistoryRows({
  marks,
  rows,
  school,
  timeZone,
}: {
  marks: string;
  rows: readonly HistoryRow[];
  school: string;
  timeZone: string;
}) {
  const formatDay = useFormatIsoDate();
  const days = Object.groupBy(rows, ({ at }) => getIsoDay({ now: new Date(at), timeZone }));

  return (
    <div className="flex flex-col gap-8">
      {Object.entries(days).map(([day, found = []]) => (
        <section className="flex flex-col gap-1" key={day}>
          <h2 className="text-muted-foreground text-sm">{formatDay(day, "sentence")}</h2>
          <ListGroup>
            {found.map((row) => (
              <Row key={row.id} marks={marks} row={row} school={school} timeZone={timeZone} />
            ))}
          </ListGroup>
        </section>
      ))}
    </div>
  );
}

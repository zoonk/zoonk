import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableRow } from "@/components/admin-table-row";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { type DisputedTakeRow } from "@zoonk/core/spoken-takes/spoken-take-contract";
import { TableCell } from "@zoonk/ui/components/table";
import { cn } from "@zoonk/ui/lib/utils";
import { RECORDING_LABELS, formatDaysLeft, isDeletedSoon } from "./_utils/recording-labels";

/** A row leads with the sentence the learner read, so staff can tell one recording from the next. */
export async function RecordingRow({
  now,
  showLabel,
  take,
}: {
  now: Date;
  showLabel: boolean;
  take: DisputedTakeRow;
}) {
  const timeZone = await getAdminTimeZone();

  return (
    <AdminTableRow>
      <AdminNameCell
        href={`/feedback/recordings/${take.id}`}
        note={languageName(take.language)}
        title={take.sentence}
      />
      {showLabel ? <TableCell>{take.label ? RECORDING_LABELS[take.label] : "—"}</TableCell> : null}
      <TableCell>{formatDate(take.disputedAt, { timeZone })}</TableCell>
      <TableCell
        className={cn("tabular-nums", isDeletedSoon(take.expiresAt, now) && "text-warning-text")}
      >
        {formatDaysLeft(take.expiresAt, now)}
      </TableCell>
    </AdminTableRow>
  );
}

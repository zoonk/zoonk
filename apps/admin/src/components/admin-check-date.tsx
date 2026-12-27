import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate, formatDateTime } from "@/lib/format";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { StateMark } from "./state-mark";

/** A date and, once it has passed, its mark beside it on the same line. */
export async function AdminCheckDate({
  date,
  dateTime = false,
  emptyLabel,
  kind,
  prefix,
}: {
  date: Date | null;
  dateTime?: boolean;
  /** A table's empty cell is a dash, like every other one. */
  emptyLabel?: string;
  kind: "next-check" | "valid-until";
  prefix?: string;
}) {
  if (!date) {
    return emptyLabel ?? (kind === "valid-until" ? "No end date" : "No check scheduled");
  }

  const [now, timeZone] = await Promise.all([getRequestInstant(), getAdminTimeZone()]);
  const expires = kind === "valid-until";
  // The daily sweep makes a check up to a day after it's due.
  const isLate = expires ? date < now : date < new Date(now.getTime() - MS_PER_DAY);
  const label = dateTime ? formatDateTime(date, { timeZone }) : formatDate(date, { timeZone });

  return (
    <span className="inline-flex flex-wrap gap-x-2 gap-y-1 in-[td]:flex-nowrap in-[td]:justify-end">
      <span>
        {prefix}
        <span className="whitespace-nowrap">{label}</span>
      </span>
      {isLate && (
        <StateMark state={expires ? "out_of_date" : "past_due"}>
          {expires ? undefined : "Overdue"}
        </StateMark>
      )}
    </span>
  );
}

import { AdminTableRow } from "@/components/admin-table-row";
import { type SignupRetentionRow, getSignupRetention } from "@/data/stats/get-signup-retention";
import { formatDay, formatPercent } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@zoonk/ui/components/table";
import { AdminAnalysisTable } from "../_components/admin-analysis-table";
import { toPercent } from "../_utils/metric-trend";
import { type StatsPeriod } from "../_utils/stats-period";

export async function RetentionAnalysis({ statsPeriod }: { statsPeriod: StatsPeriod }) {
  const rows = await getSignupRetention(
    statsPeriod.current.start,
    statsPeriod.current.end,
    statsPeriod.timeZone,
  );

  return (
    <AdminAnalysisTable description="Each share shows who studied after signup. It includes learners once the day or range has passed in their time zone. A dash means no one is eligible yet.">
      <Table
        className="max-sm:[&_td]:px-1 max-sm:[&_th]:px-1 max-sm:[&_th]:text-balance max-sm:[&_th]:whitespace-normal"
        scrollLabel="Study after signup"
      >
        <TableHeader>
          <AdminTableRow>
            <TableHead>Signup week</TableHead>
            <TableHead numeric>Signups</TableHead>
            <TableHead numeric>
              Days <span className="whitespace-nowrap">7–13</span>
            </TableHead>
            <TableHead numeric>
              Days <span className="whitespace-nowrap">28–34</span>
            </TableHead>
            <TableHead numeric>Day 1</TableHead>
            <TableHead numeric>Day 7</TableHead>
            <TableHead numeric>Day 30</TableHead>
          </AdminTableRow>
        </TableHeader>

        <TableBody>
          {rows.length > 0 ? (
            rows.map((row) => <RetentionRow key={row.signupWeek.toISOString()} row={row} />)
          ) : (
            <AdminTableRow>
              <TableCell className="text-muted-foreground" colSpan={7}>
                No signups in this period.
              </TableCell>
            </AdminTableRow>
          )}
        </TableBody>
      </Table>
    </AdminAnalysisTable>
  );
}

function RetentionRow({ row }: { row: SignupRetentionRow }) {
  return (
    <AdminTableRow>
      <TableCell className="font-medium max-sm:whitespace-normal">
        {formatDay(row.signupWeek)}
      </TableCell>
      <TableCell numeric>{row.signups.toLocaleString("en")}</TableCell>
      <RetentionCell eligible={row.week2Eligible} retained={row.week2Retained} />
      <RetentionCell eligible={row.week5Eligible} retained={row.week5Retained} />
      <RetentionCell eligible={row.d1Eligible} retained={row.d1Retained} />
      <RetentionCell eligible={row.d7Eligible} retained={row.d7Retained} />
      <RetentionCell eligible={row.d30Eligible} retained={row.d30Retained} />
    </AdminTableRow>
  );
}

function RetentionCell({ eligible, retained }: { eligible: number; retained: number }) {
  return (
    <TableCell numeric>
      {formatPercent(toPercent({ denominator: eligible, numerator: retained }))}
      {eligible > 0 ? (
        <span className="text-muted-foreground text-xs max-sm:block sm:ml-2">
          {retained}/{eligible}
        </span>
      ) : null}
    </TableCell>
  );
}

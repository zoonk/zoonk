import { AdminTableRow } from "@/components/admin-table-row";
import { MasteryMark } from "@/components/mastery-meter";
import { countLearnerSkillsByState, getMasteryTrend } from "@/data/stats/get-mastery-trend";
import { formatPercent } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@zoonk/ui/components/table";
import { sumOf } from "@zoonk/utils/number";
import { AdminAnalysisTrend } from "../_components/admin-analysis-trend";
import { AdminMetricTrendChart } from "../_components/admin-metric-trend-chart";
import { buildMetricTrend, toPercent } from "../_utils/metric-trend";
import { type StatsPeriod } from "../_utils/stats-period";

export async function MasteryAnalysis({ statsPeriod }: { statsPeriod: StatsPeriod }) {
  const { chartPeriod, comparisonLabel, current, previous } = statsPeriod;

  const [currentRows, previousRows, states] = await Promise.all([
    getMasteryTrend(current.start, current.end, chartPeriod, statsPeriod.timeZone),
    getMasteryTrend(previous.start, previous.end, chartPeriod, statsPeriod.timeZone),
    countLearnerSkillsByState(),
  ]);

  const solid = sumOf(currentRows.map((row) => row.solid));
  const mastered = sumOf(currentRows.map((row) => row.mastered));

  const dataPoints = buildMetricTrend({
    emptyValue: 0,
    points: currentRows.map((row) => ({ count: row.solid + row.mastered, date: row.date })),
    statsPeriod,
  });

  return (
    <AdminAnalysisTrend
      comparison={{
        comparisonLabel,
        current: solid + mastered,
        previous: sumOf(previousRows.map((row) => row.solid + row.mastered)),
      }}
      description={`Learner skills now solid (${solid.toLocaleString("en")}) or mastered (${mastered.toLocaleString("en")}), by the date of the review that last confirmed them.`}
      value={(solid + mastered).toLocaleString("en")}
    >
      <AdminMetricTrendChart dataPoints={dataPoints} label="Mastery growth" valueFormat="number" />
      <MasteryStateTable states={states} />
    </AdminAnalysisTrend>
  );
}

function MasteryStateTable({
  states,
}: {
  states: Awaited<ReturnType<typeof countLearnerSkillsByState>>;
}) {
  const total = sumOf(states.map((row) => row.count));

  return (
    <Table scrollLabel="Table">
      <TableHeader>
        <AdminTableRow>
          <TableHead>Current state (all time)</TableHead>
          <TableHead numeric>Learner skills</TableHead>
          <TableHead numeric>Share</TableHead>
        </AdminTableRow>
      </TableHeader>

      <TableBody>
        {states.length > 0 ? (
          states.map((row) => (
            <AdminTableRow key={row.state}>
              <TableCell className="font-medium">
                <MasteryMark state={row.state} />
              </TableCell>
              <TableCell numeric>{row.count.toLocaleString("en")}</TableCell>
              <TableCell numeric>
                {formatPercent(toPercent({ denominator: total, numerator: row.count }))}
              </TableCell>
            </AdminTableRow>
          ))
        ) : (
          <AdminTableRow>
            <TableCell className="text-muted-foreground" colSpan={3}>
              No learner skills yet.
            </TableCell>
          </AdminTableRow>
        )}
      </TableBody>
    </Table>
  );
}

import { AdminSection } from "@/components/admin-section";
import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { getSchoolUse } from "@/data/schools/schools";
import { formatUsd } from "@/lib/ai-format";
import { formatMonth } from "@/lib/format";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { TableCell } from "@zoonk/ui/components/table";
import { sumOf } from "@zoonk/utils/number";

const NUMBERS = [
  { align: "right" as const, label: "Students" },
  { align: "right" as const, label: "Attendance" },
  { align: "right" as const, label: "Work done" },
  { align: "right" as const, label: "Messages" },
  { align: "right" as const, label: "AI cost" },
];

type Use = NonNullable<Awaited<ReturnType<typeof getSchoolUse>>>;
type Counts = { attendance: number; messages: number; students: number; work: number };
type Row = { cost: number; counts: Counts | null; id: string; name: string };

function monthName(month: string): string {
  return formatMonth(new Date(`${month}-01T00:00:00Z`), { year: true });
}

function sumCounts(rows: readonly Row[]): Counts {
  const counted = rows.flatMap(({ counts }) => counts ?? []);

  return {
    attendance: sumOf(counted.map(({ attendance }) => attendance)),
    messages: sumOf(counted.map(({ messages }) => messages)),
    students: sumOf(counted.map(({ students }) => students)),
    work: sumOf(counted.map(({ work }) => work)),
  };
}

function costOf({ costs }: Use, { month, schoolId }: { month: string; schoolId: string }): number {
  return costs.find((cost) => cost.month === month && cost.schoolId === schoolId)?.cost ?? 0;
}

/** A network's schools side by side in its last counted month, or one school month by month. */
function toRows(use: Use): { month: string | null; rows: Row[] } {
  const [only, ...others] = use.schools;

  if (only && others.length === 0) {
    return {
      month: null,
      rows: only.months.map((counts) => ({
        cost: costOf(use, { month: counts.month, schoolId: only.id }),
        counts,
        id: counts.month,
        name: monthName(counts.month),
      })),
    };
  }

  const month =
    use.schools
      .flatMap(({ months }) => months.map((one) => one.month))
      .toSorted()
      .at(-1) ?? null;

  return {
    month,
    rows: use.schools.map(({ id, months, name }) => ({
      cost: month ? costOf(use, { month, schoolId: id }) : 0,
      counts: months.find((one) => one.month === month) ?? null,
      id,
      name,
    })),
  };
}

function CountCells({ cost, counts }: Pick<Row, "cost" | "counts">) {
  return (
    <>
      <TableCell numeric>{counts?.students.toLocaleString("en") ?? "—"}</TableCell>
      <TableCell numeric>{counts?.attendance.toLocaleString("en") ?? "—"}</TableCell>
      <TableCell numeric>{counts?.work.toLocaleString("en") ?? "—"}</TableCell>
      <TableCell numeric>{counts?.messages.toLocaleString("en") ?? "—"}</TableCell>
      <TableCell numeric>{formatUsd(cost)}</TableCell>
    </>
  );
}

/** Only for us: a school never sees it, and nothing stops when it's full. */
function AiMonth({ ai: { costUsd, isHigh, paidUsd } }: Pick<Use, "ai">) {
  return (
    <AdminSection title="AI this month">
      <span className="flex max-w-xs items-center gap-4 text-sm">
        <span className="whitespace-nowrap">
          {formatUsd(costUsd)}
          {paidUsd !== null && ` of the ${formatUsd(paidUsd, "whole")} it pays`}
        </span>
        {paidUsd !== null && (
          <Meter as="span" className="flex-1">
            <MeterFill
              as="span"
              className={isHigh ? "bg-warning" : "bg-success"}
              share={paidUsd > 0 ? costUsd / paidUsd : 1}
            />
          </Meter>
        )}
      </span>
    </AdminSection>
  );
}

/** Counts a school keeps each month, and what our AI cost for it. Nobody's records are read here. */
export async function SchoolUse({ id }: { id: string }) {
  const use = await getSchoolUse(id);
  const { month, rows } = use ? toRows(use) : { month: null, rows: [] };
  const isCounted = rows.some(({ counts }) => counts !== null);

  return (
    <>
      {use && <AiMonth ai={use.ai} />}
      <AdminTableColumns
        columns={[{ label: month ? monthName(month) : "Month" }, ...NUMBERS]}
        emptyLabel="Counted every night. The first numbers come tomorrow."
        isEmpty={!isCounted}
      >
        {month && rows.length > 1 && (
          <AdminTableRow className="font-medium">
            <TableCell>All {rows.length}</TableCell>
            <CountCells cost={sumOf(rows.map(({ cost }) => cost))} counts={sumCounts(rows)} />
          </AdminTableRow>
        )}
        {rows.map(({ cost, counts, id: rowId, name }) => (
          <AdminTableRow key={rowId}>
            <TableCell>{name}</TableCell>
            <CountCells cost={cost} counts={counts} />
          </AdminTableRow>
        ))}
      </AdminTableColumns>
    </>
  );
}

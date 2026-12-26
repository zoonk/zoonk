import { AdminSection } from "@/components/admin-section";
import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { formatMoney } from "@/components/contracts/contract-words";
import { DetailField, DetailFields } from "@/components/detail-field";
import { StateMark } from "@/components/state-mark";
import { formatDay } from "@/lib/format";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";
import { TableCell } from "@zoonk/ui/components/table";

type Month = TeamsCustomerDetail["months"][number];

const CENTS = 100;

const FIXED_COLUMN = { align: "right" as const, label: "Agreed" };

const COLUMNS = [
  { label: "Month" },
  { align: "right" as const, label: "People", size: "narrow" as const },
  { align: "right" as const, label: "For people" },
  { align: "right" as const, label: "For AI" },
  { align: "right" as const, label: "They pay" },
  { align: "right" as const, label: "AI costs us" },
];

function toOurCost({ aiCostUsd, currency, usdRate }: Month): string {
  return formatMoney(Math.round(aiCostUsd * CENTS * usdRate), currency);
}

export function MonthMoney({
  ceiling,
  month,
}: {
  ceiling: TeamsCustomerDetail["ceiling"];
  month: Month;
}) {
  const { aiCostUsd, currency, fixedCents, people, usdRate, totalCents } = month;
  const left = totalCents - Math.round(aiCostUsd * CENTS * usdRate);

  return (
    <AdminSection title="This month">
      <DetailFields>
        <DetailField label="They pay" mono>
          {formatMoney(totalCents, currency)}
        </DetailField>
        {fixedCents > 0 && (
          <DetailField label="Agreed for everybody" mono>
            {formatMoney(fixedCents, currency)}
          </DetailField>
        )}
        <DetailField label={`${people.count.toLocaleString("en")} people`} mono>
          {formatMoney(people.cents, currency)}
        </DetailField>
        <DetailField label="AI" mono>
          {formatMoney(month.ai.cents, currency)}
        </DetailField>
        {ceiling && (
          <DetailField label="Our ceiling on AI" mono>
            {formatMoney(ceiling.ceilingCents, ceiling.currency)}
          </DetailField>
        )}
        <DetailField label="AI costs us" mono>
          {toOurCost(month)}
        </DetailField>
        <DetailField label="Before taxes" mono>
          {formatMoney(left, currency)}
        </DetailField>
      </DetailFields>
    </AdminSection>
  );
}

export function TeamUse({ months }: Pick<TeamsCustomerDetail, "months">) {
  const hasFixed = months.some(({ fixedCents }) => fixedCents > 0);
  const [first, ...others] = COLUMNS;
  const columns = hasFixed && first ? [first, FIXED_COLUMN, ...others] : COLUMNS;

  return (
    <AdminTableColumns columns={columns} emptyLabel="Nothing yet." isEmpty={months.length === 0}>
      {months.map((month) => (
        <AdminTableRow key={month.id}>
          <TableCell>
            {`${formatDay(month.firstDay)} to ${formatDay(month.lastDay)}`}
            {month.isUnpaid && (
              <span className="ms-3">
                <StateMark state="unpaid">Not paid</StateMark>
              </span>
            )}
          </TableCell>
          {hasFixed && (
            <TableCell numeric>{formatMoney(month.fixedCents, month.currency)}</TableCell>
          )}
          <TableCell numeric>{month.people.count.toLocaleString("en")}</TableCell>
          <TableCell numeric>{formatMoney(month.people.cents, month.currency)}</TableCell>
          <TableCell numeric>{formatMoney(month.ai.cents, month.currency)}</TableCell>
          <TableCell numeric>{formatMoney(month.totalCents, month.currency)}</TableCell>
          <TableCell numeric>{toOurCost(month)}</TableCell>
        </AdminTableRow>
      ))}
    </AdminTableColumns>
  );
}

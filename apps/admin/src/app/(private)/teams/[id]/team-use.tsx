import { AdminSection } from "@/components/admin-section";
import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { formatMoney } from "@/components/contracts/contract-words";
import { DetailField, DetailFields } from "@/components/detail-field";
import { formatDay } from "@/lib/format";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";
import { TableCell } from "@zoonk/ui/components/table";
import { MS_PER_DAY } from "@zoonk/utils/date";

type Month = TeamsCustomerDetail["months"][number];

const CENTS = 100;

const COLUMNS = [
  { label: "Month" },
  { align: "right" as const, label: "People", size: "narrow" as const },
  { align: "right" as const, label: "For people" },
  { align: "right" as const, label: "For AI" },
  { align: "right" as const, label: "They pay" },
  { align: "right" as const, label: "AI costs us" },
];

/** What our AI cost, in their currency, so it can be set beside what they pay. */
function toOurCost({ aiCostUsd, currency, perDollar }: Month): string {
  return formatMoney(Math.round(aiCostUsd * CENTS * perDollar), currency);
}

/** The same numbers as the company's own bill, beside what the ledger says its AI cost us. */
export function MonthMoney({
  ceiling,
  month,
}: {
  ceiling: TeamsCustomerDetail["ceiling"];
  month: Month;
}) {
  const { aiCostUsd, currency, people, perDollar, totalCents } = month;
  const left = totalCents - Math.round(aiCostUsd * CENTS * perDollar);

  return (
    <AdminSection title="This month">
      <DetailFields>
        <DetailField label="They pay" mono>
          {formatMoney(totalCents, currency)}
        </DetailField>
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
  return (
    <AdminTableColumns columns={COLUMNS} emptyLabel="Nothing yet." isEmpty={months.length === 0}>
      {months.map((month) => (
        <AdminTableRow key={month.id}>
          <TableCell>{`${formatDay(month.startsAt)} to ${formatDay(new Date(month.endsAt.getTime() - MS_PER_DAY))}`}</TableCell>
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

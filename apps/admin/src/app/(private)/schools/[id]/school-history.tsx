import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { describeDays } from "@/components/contracts/contract-terms-list";
import { formatMoney, planLabel } from "@/components/contracts/contract-words";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime, formatDay } from "@/lib/format";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { TableCell } from "@zoonk/ui/components/table";

type Entry = { at: Date; id: string; note?: string | null; what: string; who: string | null };

const COLUMNS = [
  { label: "What", twoLines: true },
  { label: "Who", size: "wide" as const },
  { label: "When", size: "text" as const },
];

type Contract = SchoolCustomerDetail["contracts"][number];

function describeTerms(contract: Contract): string {
  const { currency, people, plan, price } = contract;

  return [
    planLabel(plan),
    describeDays(contract),
    people && `${people.toLocaleString("en")} students`,
    price !== null && currency ? formatMoney(price, currency) : "trial",
  ]
    .filter(Boolean)
    .join(", ");
}

function listContractEntries(contract: Contract, names: Record<string, string>): Entry[] {
  const nameOf = (id: string | null) => (id ? (names[id] ?? null) : null);

  const { askedFor, contactName, createdAt, endedAt, endedById, endedWhy, givenAt, givenById, id } =
    contract;

  return [
    ...(askedFor
      ? [
          {
            at: createdAt,
            id: `${id} asked`,
            note: askedFor.replace("\n", ": "),
            what: "Asked to talk",
            who: contactName,
          },
        ]
      : []),
    ...(givenAt
      ? [
          {
            at: givenAt,
            id: `${id} given`,
            note: describeTerms(contract),
            // Nobody of ours gave a trial the school started itself.
            what: givenById ? "Plan given" : "Trial started",
            who: givenById ? nameOf(givenById) : contactName,
          },
        ]
      : []),
    ...(endedAt
      ? [
          {
            at: endedAt,
            id: `${id} ended`,
            note: endedWhy ?? "For a new one",
            what:
              contract.state === "declined"
                ? "Request closed"
                : `${planLabel(contract.plan)} ${contract.stage === "neverStarted" ? "taken back" : "ended early"}`,
            who: nameOf(endedById),
          },
        ]
      : []),
    ...contract.payments.flatMap((payment) =>
      payment.paidOn
        ? [
            {
              at: payment.updatedAt,
              id: payment.id,
              note: `It came ${formatDay(payment.paidOn)}`,
              what: `Payment due ${formatDay(payment.dueOn)} marked as paid`,
              who: nameOf(payment.saidById),
            },
          ]
        : [],
    ),
  ];
}

function listAgreementEntries({ agreements, names }: SchoolCustomerDetail): Entry[] {
  return agreements.flatMap((agreement) => {
    const { acceptedAt, acceptedByName, checkNote, checkedAt, checkedById, id, refusedAt, school } =
      agreement;

    const settledAt = checkedAt ?? refusedAt;

    return [
      {
        at: acceptedAt,
        id: `${id} accepted`,
        note: school.name,
        what: "Data agreement accepted",
        who: acceptedByName,
      },
      ...(settledAt
        ? [
            {
              at: settledAt,
              id: `${id} settled`,
              note: checkNote,
              what: checkedAt ? `${acceptedByName} confirmed` : `${acceptedByName} not confirmed`,
              who: checkedById ? (names[checkedById] ?? null) : null,
            },
          ]
        : []),
    ];
  });
}

/** What was agreed and changed, by whom. The plans that ended are here with their terms. */
export async function SchoolHistory({ customer }: { customer: SchoolCustomerDetail }) {
  const timeZone = await getAdminTimeZone();

  const entries = [
    ...customer.contracts.flatMap((contract) => listContractEntries(contract, customer.names)),
    ...listAgreementEntries(customer),
  ].toSorted((a, b) => Number(b.at) - Number(a.at));

  return (
    <AdminTableColumns columns={COLUMNS} emptyLabel="Nothing yet." isEmpty={entries.length === 0}>
      {entries.map(({ at, id, note, what, who }) => (
        <AdminTableRow key={id}>
          <TableCell className="whitespace-normal">
            <span className="block font-medium">{what}</span>
            {note && <span className="text-muted-foreground block text-xs">{note}</span>}
          </TableCell>
          <TableCell>{who ?? "—"}</TableCell>
          <TableCell className="text-muted-foreground">
            {formatDateTime(at, { timeZone })}
          </TableCell>
        </AdminTableRow>
      ))}
    </AdminTableColumns>
  );
}

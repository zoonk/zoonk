import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime, formatDay } from "@/lib/format";
import { type Contract } from "@zoonk/core/contracts/contract";
import { TableCell } from "@zoonk/ui/components/table";
import { describeDays } from "./contract-terms-list";
import { type PeopleWords, formatMoney, planLabel } from "./contract-words";

export type HistoryEntry = {
  at: Date;
  id: string;
  note?: string | null;
  what: string;
  who: string | null;
};

const COLUMNS = [
  { label: "What", twoLines: true },
  { label: "Who", size: "wide" as const },
  { label: "When", size: "text" as const },
];

function describeTerms(contract: Contract, { many }: PeopleWords): string {
  const { currency, people, plan, price } = contract;

  return [
    planLabel(plan),
    describeDays(contract),
    people && `${people.toLocaleString("en")} ${many.toLowerCase()}`,
    price !== null && currency ? formatMoney(price, currency) : "trial",
  ]
    .filter(Boolean)
    .join(", ");
}

function listContractEntries({
  contract,
  names,
  people,
}: {
  contract: Contract;
  names: Record<string, string>;
  people: PeopleWords;
}): HistoryEntry[] {
  const nameOf = (id: string | null) => (id ? (names[id] ?? null) : null);

  const { askedFor, contactName, createdAt, endedAt, endedById, endedWhy, givenAt, givenById, id } =
    contract;

  const isOwnTrial = givenById === null && contract.price === null;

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
            note: describeTerms(contract, people),
            // Nobody of ours gave a trial somebody started by coming in.
            what: isOwnTrial ? "Trial started" : "Plan given",
            who: isOwnTrial ? contactName : nameOf(givenById),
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
                : `${planLabel(contract.plan)} ${contract.stage === "takenBack" ? "taken back" : "ended early"}`,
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

export async function ContractHistory({
  contracts,
  more,
  names,
  people,
}: {
  contracts: readonly Contract[];
  /** What else happened to this customer, in the same list. */
  more?: readonly HistoryEntry[];
  names: Record<string, string>;
  people: PeopleWords;
}) {
  const timeZone = await getAdminTimeZone();

  const entries = [
    ...contracts.flatMap((contract) => listContractEntries({ contract, names, people })),
    ...(more ?? []),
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

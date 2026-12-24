import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime, formatDay } from "@/lib/format";
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { TableCell } from "@zoonk/ui/components/table";
import { describeDays } from "./contract-terms-list";
import { type PeopleWords, formatMoney, planLabel } from "./contract-words";

type Entry = { at: Date; id: string; note?: string | null; what: string; who: string | null };

const COLUMNS = [
  { label: "What", twoLines: true },
  { label: "Who", size: "wide" as const },
  { label: "When", size: "text" as const },
];

function describeTerms(contract: ShownContract, { many }: PeopleWords): string {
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
  contract: ShownContract;
  names: Record<string, string>;
  people: PeopleWords;
}): Entry[] {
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
            note: describeTerms(contract, people),
            what: "Plan given",
            who: nameOf(givenById),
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

/** What was agreed and changed, by whom. The plans that ended are here with their terms. */
export async function ContractHistory({
  contracts,
  names,
  people,
}: {
  contracts: readonly ShownContract[];
  /** Our team's, by account. */
  names: Record<string, string>;
  people: PeopleWords;
}) {
  const timeZone = await getAdminTimeZone();

  const entries = contracts
    .flatMap((contract) => listContractEntries({ contract, names, people }))
    .toSorted((a, b) => Number(b.at) - Number(a.at));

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

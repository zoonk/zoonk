import { ContractHistory, type HistoryEntry } from "@/components/contracts/contract-history";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { STUDENTS } from "../school-words";

function listAgreementEntries({ agreements, names }: SchoolCustomerDetail): HistoryEntry[] {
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
export function SchoolHistory({ customer }: { customer: SchoolCustomerDetail }) {
  return (
    <ContractHistory
      contracts={customer.contracts}
      more={listAgreementEntries(customer)}
      names={customer.names}
      people={STUDENTS}
    />
  );
}

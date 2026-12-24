import { AdminDetailColumns } from "@/components/admin-detail";
import { AdminSection, AdminSectionEmpty } from "@/components/admin-section";
import { ContractContact } from "@/components/contracts/contract-facts";
import { ContractPayments } from "@/components/contracts/contract-payments";
import { ContractTermsList } from "@/components/contracts/contract-terms-list";
import { DetailField, DetailFields } from "@/components/detail-field";
import { formatDay } from "@/lib/format";
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";
import { PEOPLE } from "../team-words";
import { toFacts } from "./plan-draft";
import { MonthMoney } from "./team-use";

/** What they told us before we agreed on anything. */
export function RequestSection({ request }: { request: ShownContract }) {
  return (
    <AdminSection title="What they asked">
      <p className="text-sm leading-6 whitespace-pre-line">{request.askedFor}</p>
    </AdminSection>
  );
}

function CardPlan({ plans }: Pick<TeamsCustomerDetail, "plans">) {
  const card = plans.find(({ isCard }) => isCard);

  return card ? (
    <AdminSection title="What it has">
      <DetailFields>
        <DetailField label="Pays by">Card, in the app</DetailField>
        <DetailField label="Since">{formatDay(new Date(card.startsOn))}</DetailField>
        {card.endsOn && <DetailField label="Until">{formatDay(new Date(card.endsOn))}</DetailField>}
      </DetailFields>
    </AdminSection>
  ) : (
    <AdminSectionEmpty>No plan yet.</AdminSectionEmpty>
  );
}

export function TeamContract({ customer }: { customer: TeamsCustomerDetail }) {
  const { ceiling, company, contracts, currentId, months, people, plans, today } = customer;
  const contract = contracts.find(({ id, state }) => id === currentId && state === "agreed");
  const request = contracts.find(({ state }) => state === "asked");
  const shown = contract ?? request;
  const running = months.find(({ isRunning }) => isRunning);

  return (
    <AdminDetailColumns
      aside={
        <>
          {shown && <ContractContact contractId={shown.id} facts={toFacts(shown)} />}
          {running && <MonthMoney ceiling={ceiling} month={running} />}
        </>
      }
    >
      {request && <RequestSection request={request} />}
      {contract && (
        <AdminSection title="What was agreed">
          <ContractTermsList
            contract={contract}
            covers={null}
            fileHref={`/teams/${company.id}/files?of=${contract.id}`}
            people={PEOPLE}
            peopleNow={people}
          />
        </AdminSection>
      )}
      {contract?.currency && contract.payments.length > 0 && (
        <AdminSection title="Payments">
          <ContractPayments
            currency={contract.currency}
            fileHref={(paymentId) => `/teams/${company.id}/files?of=${paymentId}`}
            payments={contract.payments}
            today={today}
          />
        </AdminSection>
      )}
      {!contract && !request && <CardPlan plans={plans} />}
    </AdminDetailColumns>
  );
}

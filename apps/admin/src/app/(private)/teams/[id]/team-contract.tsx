import { AdminDetailColumns } from "@/components/admin-detail";
import { AdminSection, AdminSectionEmpty } from "@/components/admin-section";
import { ContractContact } from "@/components/contracts/contract-facts";
import { ContractPayments } from "@/components/contracts/contract-payments";
import { ContractTermsList, describeDays } from "@/components/contracts/contract-terms-list";
import { DetailField, DetailFields } from "@/components/detail-field";
import { formatDay } from "@/lib/format";
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";
import { PEOPLE } from "../team-words";
import { toFacts } from "./plan-draft";
import { TakeBackButton } from "./take-back-button";
import { MonthMoney } from "./team-use";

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

type Contract = TeamsCustomerDetail["contracts"][number];

type Shown = { companyId: string; contract: Contract; today: string };

function Payments({
  companyId,
  contract: { currency },
  payments,
  title,
  today,
}: Shown & { payments: Contract["payments"]; title: string }) {
  return (
    currency &&
    payments.length > 0 && (
      <AdminSection title={title}>
        <ContractPayments
          currency={currency}
          fileHref={(paymentId) => `/teams/${companyId}/files?of=${paymentId}`}
          payments={payments}
          today={today}
        />
      </AdminSection>
    )
  );
}

/** Agreed for later, while another one is on or starts before it. */
function NextPlan({ people, ...shown }: Shown & { people: number }) {
  const { companyId, contract, today } = shown;
  const startsOn = contract.startsOn ? formatDay(contract.startsOn) : "";

  return (
    <>
      <AdminSection
        action={
          <TakeBackButton
            companyId={companyId}
            contractId={contract.id}
            startsOn={startsOn}
            today={today}
          />
        }
        title={`From ${startsOn}`}
      >
        <ContractTermsList
          contract={contract}
          covers={null}
          fileHref={`/teams/${companyId}/files?of=${contract.id}`}
          people={PEOPLE}
          peopleNow={people}
        />
      </AdminSection>
      <Payments {...shown} payments={contract.payments} title={`Payments from ${startsOn}`} />
    </>
  );
}

/** Once the next one starts, nothing after that is asked for. */
function listStillAsked({ payments }: Contract, next: Contract | undefined) {
  const until = next?.startsOn;
  return until ? payments.filter(({ dueOn, paidOn }) => paidOn || dueOn < until) : payments;
}

export function TeamContract({ customer }: { customer: TeamsCustomerDetail }) {
  const { ceiling, company, contracts, currentId, months, people, plans, today } = customer;
  const contract = contracts.find(({ id, state }) => id === currentId && state === "agreed");
  const request = contracts.find(({ state }) => state === "asked");
  const shown = contract ?? request;
  const running = months.find(({ isRunning }) => isRunning);
  const others = contracts.filter(({ id }) => id !== contract?.id).toReversed();
  const later = others.filter(({ stage }) => stage === "upcoming");
  const over = others.filter(({ stage }) => stage === "ended");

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
      {over.map((earlier) => (
        <Payments
          companyId={company.id}
          contract={earlier}
          key={earlier.id}
          payments={earlier.payments.filter(({ amount, paidOn }) => amount && !paidOn)}
          title={`Still owed, ${describeDays(earlier)}`}
          today={today}
        />
      ))}
      {contract && (
        <Payments
          companyId={company.id}
          contract={contract}
          payments={listStillAsked(contract, later[0])}
          title="Payments"
          today={today}
        />
      )}
      {later.map((next) => (
        <NextPlan
          companyId={company.id}
          contract={next}
          key={next.id}
          people={people}
          today={today}
        />
      ))}
      {!contract && !request && <CardPlan plans={plans} />}
    </AdminDetailColumns>
  );
}

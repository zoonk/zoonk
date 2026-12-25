import { AdminDetailColumns } from "@/components/admin-detail";
import { AdminSection, AdminSectionEmpty } from "@/components/admin-section";
import { ContractContact } from "@/components/contracts/contract-facts";
import { ContractPayments } from "@/components/contracts/contract-payments";
import { ContractTermsList } from "@/components/contracts/contract-terms-list";
import { DetailField, DetailFields } from "@/components/detail-field";
import { formatDay } from "@/lib/format";
import { type Contract as TeamRequest } from "@zoonk/core/contracts/contract";
import { type TeamsCustomerDetail } from "@zoonk/core/teams/staff/get-teams-customer";
import { PEOPLE } from "../team-words";
import { toFacts } from "./plan-draft";
import { TakeBackButton } from "./take-back-button";
import { MonthMoney } from "./team-use";

export function RequestSection({ request }: { request: TeamRequest }) {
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
        <DetailField label="Since">{formatDay(card.startsOn)}</DetailField>
        {card.lastDay && <DetailField label="Until">{formatDay(card.lastDay)}</DetailField>}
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
  contract: { currency, payments, priceUnit, soFar },
  onlyOwed = false,
  title,
  today,
}: Shown & { onlyOwed?: boolean; title: string }) {
  const shown = onlyOwed ? payments.filter(({ paidOn }) => !paidOn) : payments;

  return (
    currency &&
    shown.length + soFar.length > 0 && (
      <AdminSection title={title}>
        <ContractPayments
          currency={currency}
          fileHref={(paymentId) => `/teams/${companyId}/files?of=${paymentId}`}
          payments={shown}
          priceUnit={priceUnit}
          soFar={soFar}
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
      <Payments {...shown} title={`Payments from ${startsOn}`} />
    </>
  );
}

function describeRun({ startsOn, stopsOn }: Contract): string {
  return [startsOn, stopsOn].map((day) => day && formatDay(day)).join(" to ");
}

export function TeamContract({ customer }: { customer: TeamsCustomerDetail }) {
  const { ceiling, company, contracts, currentId, months, people, plans, today } = customer;
  const contract = contracts.find(({ id, state }) => id === currentId && state === "agreed");
  const request = contracts.find(({ state }) => state === "asked");
  const shown = contract ?? request;
  const running = months.find(({ isNow }) => isNow);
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
          onlyOwed
          title={`Still owed, ${describeRun(earlier)}`}
          today={today}
        />
      ))}
      {contract && (
        <Payments companyId={company.id} contract={contract} title="Payments" today={today} />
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

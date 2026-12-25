import { AdminDetailColumns } from "@/components/admin-detail";
import { AdminSection, AdminSectionEmpty } from "@/components/admin-section";
import { ContractContact } from "@/components/contracts/contract-facts";
import { ContractPayments } from "@/components/contracts/contract-payments";
import { ContractTermsList } from "@/components/contracts/contract-terms-list";
import { DetailField, DetailFields } from "@/components/detail-field";
import { formatDay } from "@/lib/format";
import { type Contract as TeamRequest, isAhead, isRunning } from "@zoonk/core/contracts/contract";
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

function CardPlan({ card }: { card: NonNullable<TeamsCustomerDetail["card"]> }) {
  const until = card.stopsOn ?? card.lastDay;

  return (
    <AdminSection title="What it has">
      <DetailFields>
        <DetailField label="Pays by">Card, in the app</DetailField>
        {card.startsOn && <DetailField label="Since">{formatDay(card.startsOn)}</DetailField>}
        {until && <DetailField label="Until">{formatDay(until)}</DetailField>}
      </DetailFields>
    </AdminSection>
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

/** The contract that's on, or the last one it had when nothing is on or to come. */
function findShown({ card, contracts }: TeamsCustomerDetail): Contract | undefined {
  const isIdle = !card && !contracts.some((contract) => isAhead(contract));

  return (
    contracts.find((contract) => isRunning(contract)) ??
    (isIdle ? contracts.find(({ stage }) => stage === "ended") : undefined)
  );
}

export function TeamContract({ customer }: { customer: TeamsCustomerDetail }) {
  const { card, ceiling, company, contracts, months, people, today } = customer;
  const contract = findShown(customer);
  const request = contracts.find(({ state }) => state === "asked");
  const later = contracts.filter(({ stage }) => stage === "upcoming");
  const [next] = later;
  const contact = contract ?? next ?? request;
  const running = months.find(({ isNow }) => isNow);

  const over = contracts
    .filter(({ id, stage }) => stage === "ended" && id !== contract?.id)
    .toReversed();

  return (
    <AdminDetailColumns
      aside={
        <>
          {contact && <ContractContact contractId={contact.id} facts={toFacts(contact)} />}
          {running && <MonthMoney ceiling={ceiling} month={running} />}
        </>
      }
    >
      {request && <RequestSection request={request} />}
      {card && <CardPlan card={card} />}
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
      {later.map((upcoming) => (
        <NextPlan
          companyId={company.id}
          contract={upcoming}
          key={upcoming.id}
          people={people}
          today={today}
        />
      ))}
      {!card && !contract && !next && !request && (
        <AdminSectionEmpty>No plan yet.</AdminSectionEmpty>
      )}
    </AdminDetailColumns>
  );
}

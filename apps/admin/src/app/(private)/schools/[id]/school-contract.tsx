import { AdminDetailColumns } from "@/components/admin-detail";
import { AdminSection, AdminSectionEmpty, AdminSectionSkeleton } from "@/components/admin-section";
import { ContractContact } from "@/components/contracts/contract-facts";
import { ContractPayments } from "@/components/contracts/contract-payments";
import { ContractTermsList } from "@/components/contracts/contract-terms-list";
import { planLabel } from "@/components/contracts/contract-words";
import { DetailField, DetailFields } from "@/components/detail-field";
import { Link } from "@/components/link";
import { formatDay } from "@/lib/format";
import { type ShownContract } from "@zoonk/core/contracts/shown-contract";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { Suspense } from "react";
import { STUDENTS } from "../school-words";
import { ContentLimit } from "./content-use";
import { toFacts } from "./plan-draft";

function describeCovers({ coveredIds }: ShownContract, { school, schools }: SchoolCustomerDetail) {
  if (school.kind !== "network") {
    return null;
  }

  return coveredIds.length === 0
    ? `all ${schools.length} schools`
    : `${coveredIds.length} of ${schools.length} schools`;
}

/** What they told us before we agreed on anything. */
export function RequestSection({ request }: { request: ShownContract }) {
  return (
    <AdminSection title="What they asked">
      <p className="text-sm leading-6 whitespace-pre-line">{request.askedFor}</p>
    </AdminSection>
  );
}

/** Its network's plan, or the card it pays with: what it has with nothing signed here. */
function OtherPlan({
  customer: { currentPlanId, plans, school },
}: {
  customer: SchoolCustomerDetail;
}) {
  const plan = plans.find(({ id }) => id === currentPlanId);

  if (!plan) {
    return <AdminSectionEmpty>No plan yet.</AdminSectionEmpty>;
  }

  return (
    <AdminSection title="What it has">
      <DetailFields>
        <DetailField label="Plan">{planLabel(plan.plan)}</DetailField>
        <DetailField label={plan.isLent ? "From" : "Pays by"} mono={false}>
          {plan.isLent && school.parent ? (
            <Link className="hover:underline" href={`/schools/${school.parent.id}`}>
              {school.parent.name}
            </Link>
          ) : (
            "Card, in the app"
          )}
        </DetailField>
        {plan.endsOn && <DetailField label="Until">{formatDay(new Date(plan.endsOn))}</DetailField>}
      </DetailFields>
    </AdminSection>
  );
}

export function SchoolContract({ customer }: { customer: SchoolCustomerDetail }) {
  const { contracts, currentId, school, studentsCovered, today } = customer;
  const contract = contracts.find(({ id, state }) => id === currentId && state === "agreed");
  const request = contracts.find(({ state }) => state === "asked");
  const shown = contract ?? request;

  return (
    <AdminDetailColumns
      aside={shown && <ContractContact contractId={shown.id} facts={toFacts(shown)} />}
    >
      {request && <RequestSection request={request} />}
      {contract ? (
        <>
          <AdminSection title="What was agreed">
            <ContractTermsList
              contract={contract}
              covers={describeCovers(contract, customer)}
              fileHref={`/schools/${school.id}/files?of=${contract.id}`}
              people={STUDENTS}
              peopleNow={studentsCovered}
            />
          </AdminSection>
          <Suspense fallback={<AdminSectionSkeleton />}>
            <ContentLimit id={school.id} />
          </Suspense>
          {contract.payments.length > 0 && contract.currency && (
            <AdminSection title="Payments">
              <ContractPayments
                currency={contract.currency}
                fileHref={(paymentId) => `/schools/${school.id}/files?of=${paymentId}`}
                payments={contract.payments}
                today={today}
              />
            </AdminSection>
          )}
        </>
      ) : (
        !request && <OtherPlan customer={customer} />
      )}
    </AdminDetailColumns>
  );
}

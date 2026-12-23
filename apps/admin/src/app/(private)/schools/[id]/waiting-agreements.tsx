import { AdminSection } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { SettleAgreement } from "./settle-agreement";

type Agreement = SchoolCustomerDetail["agreements"][number];

function OfficialContact({ official }: Pick<Agreement, "official">) {
  if (!official) {
    return "In no official list. Find its phone somewhere they don’t control.";
  }

  const { email, name, phone, town } = official;

  return (
    <span className="flex flex-col gap-0.5">
      <span>{[name, town].filter(Boolean).join(", ")}</span>
      {phone && <a href={`tel:${phone.replaceAll(/[^\d+]/gu, "")}`}>{phone}</a>}
      {email && <a href={`mailto:${email}`}>{email}</a>}
      {!phone && !email && (
        <span className="text-muted-foreground">No phone or email in the list.</span>
      )}
    </span>
  );
}

export function listWaiting({ agreements, school: customer, schools }: SchoolCustomerDetail) {
  return agreements.filter(
    ({ checkedAt, refusedAt, school }) =>
      !checkedAt &&
      !refusedAt &&
      !customer.confirmedAt &&
      !schools.find(({ id }) => id === school.id)?.isConfirmed,
  );
}

/** Someone says they answer for a school's records. We call its official contact, then say yes or no. */
export async function WaitingAgreements({ customer }: { customer: SchoolCustomerDetail }) {
  const timeZone = await getAdminTimeZone();

  return listWaiting(customer).map((agreement) => {
    const { acceptedAs, acceptedAt, acceptedByName, id, official, school, version } = agreement;

    return (
      <div className="rounded-xl border px-5 pt-5 pb-3" key={id}>
        <AdminSection
          action={<SettleAgreement agreementId={id} person={acceptedByName} school={school.name} />}
          title={`Does ${acceptedByName} answer for ${school.name}’s records?`}
        >
          <DetailFields>
            <DetailField label="They say they’re">{acceptedAs}</DetailField>
            <DetailField label="Call to check" mono={false}>
              <OfficialContact official={official} />
            </DetailField>
            <DetailField label="They accepted" mono={false}>
              The data agreement {version}, on {formatDate(acceptedAt, { timeZone })}
            </DetailField>
          </DetailFields>
        </AdminSection>
      </div>
    );
  });
}

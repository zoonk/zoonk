import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { AdminSection } from "@/components/admin-section";
import { DetailField, DetailFields } from "@/components/detail-field";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDate } from "@/lib/format";
import { type SchoolCustomerDetail } from "@zoonk/core/schools/staff/get-customer";
import { Button } from "@zoonk/ui/components/button";
import { refuseJoinAction } from "./_actions/refuse-join";
import { InviteButton } from "./invite-sheet";
import { OfficialContact } from "./official-contact";

/** Someone found the school we opened, with nobody in it. We call the school before they get in. */
export async function WaitingJoins({ customer: { joins } }: { customer: SchoolCustomerDetail }) {
  const timeZone = await getAdminTimeZone();

  return joins.map(({ askedAt, email, name, official, school, userId }) => {
    const person = name ?? "Someone whose account is gone";

    return (
      <div className="rounded-xl border px-5 pt-5 pb-3" key={school.id}>
        <AdminSection
          action={
            <div className="flex gap-2">
              <AdminConfirmDialog
                action={refuseJoinAction}
                confirmLabel="Not them"
                description="Nobody tells them. They can ask again."
                title={`${person} doesn’t work at ${school.name}?`}
                trigger={
                  <Button size="sm" variant="outline">
                    Not them
                  </Button>
                }
              >
                <input name="schoolId" type="hidden" value={school.id} />
                <input name="userId" type="hidden" value={userId} />
              </AdminConfirmDialog>
              {name && (
                <InviteButton
                  people={[
                    { email: email ?? "", name, place: { id: school.id, name: school.name } },
                  ]}
                  size="sm"
                >
                  Invite
                </InviteButton>
              )}
            </div>
          }
          title={`${person} asked to get into ${school.name}`}
        >
          <DetailFields>
            {email && (
              <DetailField label="Email" mono={false}>
                <a href={`mailto:${email}`}>{email}</a>
              </DetailField>
            )}
            <DetailField label="Asked" mono={false}>
              {formatDate(askedAt, { timeZone })}
            </DetailField>
            <DetailField label="Call to check" mono={false}>
              <OfficialContact official={official} />
            </DetailField>
          </DetailFields>
        </AdminSection>
      </div>
    );
  });
}

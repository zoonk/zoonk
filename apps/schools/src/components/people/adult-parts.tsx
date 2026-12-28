import { getTeachingChoices } from "@zoonk/core/schools/classes/get-classes";
import { getContacts } from "@zoonk/core/schools/people/get-people";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import { getRoles, getStaffToInvite } from "@zoonk/core/schools/roles/get-access";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { InviteAgain } from "../invite/invite-again";
import { ContactRows } from "./contact-rows";
import { PersonFacts } from "./person-facts";
import { RelativeRow } from "./relative-row";
import { useRelationName, useRoleName } from "./role-name";
import { LeaveStaff, StaffJobs } from "./staff-jobs";

function Children({ people }: { people: SeenPerson["children"] }) {
  const toRelation = useRelationName();

  return (
    <ListGroup>
      {people.map(({ id, name, relation }) => (
        <RelativeRow detail={toRelation(relation)} id={id} key={id} name={name} />
      ))}
    </ListGroup>
  );
}

function Jobs({
  roles,
  ...props
}: Omit<React.ComponentProps<typeof StaffJobs>, "roles"> & {
  roles: Extract<Awaited<ReturnType<typeof getRoles>>, { status: "ready" }>["data"]["roles"];
}) {
  const nameRole = useRoleName();

  return (
    <StaffJobs
      {...props}
      roles={roles.map(({ name, reach, role }) => ({ name: name ?? nameRole(role), reach, role }))}
    />
  );
}

/** What somebody does here, how they get in, and everything whoever gives jobs may change about it. */
async function Staff({ areas, person }: { areas: SchoolAreas; person: SeenPerson }) {
  const { id, jobs, schoolId } = person;
  const canGive = areas.roles === "change";
  const canTeach = areas.classes === "change";

  const [choices, roles, waiting] = await Promise.all([
    canGive || canTeach ? getTeachingChoices({ schoolId }) : null,
    canGive ? getRoles({ schoolId }) : null,
    canGive ? getStaffToInvite({ schoolId }) : null,
  ]);

  const invited =
    waiting?.status === "ready" ? waiting.data.find(({ personId }) => personId === id) : undefined;

  return (
    <>
      {invited && (
        <InviteAgain
          emails={invited.emails}
          personId={id}
          schoolId={schoolId}
          until={invited.until}
        />
      )}
      <Jobs
        canGive={canGive}
        canTeach={canTeach}
        choices={choices?.status === "ready" ? choices.data.classes : []}
        jobs={jobs}
        person={{ id, name: person.name }}
        roles={roles?.status === "ready" ? roles.data.roles : []}
        schoolId={schoolId}
      />
    </>
  );
}

/** A parent, someone who works here, or both: one person has one page. */
export async function AdultParts({ areas, person }: { areas: SchoolAreas; person: SeenPerson }) {
  const { children, id, jobs, schoolId } = person;
  const [t, contacts] = await Promise.all([getExtracted(), getContacts({ personId: id })]);

  return (
    <>
      {jobs.length > 0 && <Staff areas={areas} person={person} />}
      {children.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Takes care of")}</PageSectionTitle>
          <Children people={children} />
        </PageSection>
      )}
      {(person.keepsRecords || jobs.length > 0) && contacts.status === "ready" && (
        <PageSection>
          <PageSectionTitle>{t("How to reach them")}</PageSectionTitle>
          <ContactRows
            canChange={areas.contacts === "change"}
            contacts={contacts.data.own}
            personId={id}
          />
        </PageSection>
      )}
      {areas.people === "change" && <PersonFacts isStudent={false} person={person} />}
      {jobs.length > 0 && areas.roles === "change" && (
        <LeaveStaff person={{ id, name: person.name }} schoolId={schoolId} />
      )}
    </>
  );
}

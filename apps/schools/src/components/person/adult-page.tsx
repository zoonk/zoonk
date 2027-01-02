import { InviteAgain } from "@/components/invite/invite-again";
import { useRelationName } from "@/components/people/role-name";
import { LeaveStaff } from "@/components/people/staff-jobs";
import { useJobWords } from "@/components/people/use-job-words";
import { type PersonPart, getPersonPartPath } from "@/lib/person-paths";
import { type ReadPerson } from "@/lib/read-person";
import { getStudentPath } from "@/lib/school-paths";
import { getStaffToInvite } from "@zoonk/core/schools/roles/get-access";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { Door, Doors } from "../look/doors";
import { usePartNames } from "./use-part-names";

/** What somebody does at the school, or whose family they're in: one line under their name. */
export function AdultLine({ person: { children, jobs } }: Pick<ReadPerson, "person">) {
  const nameJobs = useJobWords();
  const nameRelation = useRelationName();
  const relations = [...new Set(children.map(({ relation }) => nameRelation(relation)))];
  return [...nameJobs(jobs), ...relations].join(", ");
}

/** The children they answer for, then what there is about them. */
export function AdultDoors({
  parts,
  person: { children, id: personId },
}: Pick<ReadPerson, "person"> & { parts: ReadonlySet<PersonPart> }) {
  const names = usePartNames();

  return (
    <Doors>
      {children.map(({ id, name }) => (
        <Door
          art={<PersonFace isNamed person={{ id, name }} size="88cqw" />}
          key={id}
          open={{ href: getStudentPath(id) }}
          title={name}
        />
      ))}
      {parts.has("jobs") && (
        <Door
          kind="wall"
          open={{ href: getPersonPartPath({ part: "jobs", personId }) }}
          title={names.jobs}
        />
      )}
      {parts.has("contacts") && (
        <Door
          kind="call"
          open={{ href: getPersonPartPath({ part: "contacts", personId }) }}
          title={names.contacts}
        />
      )}
      {parts.has("details") && (
        <Door
          kind="loginCard"
          open={{ href: getPersonPartPath({ part: "details", personId }) }}
          title={names.details}
        />
      )}
    </Doors>
  );
}

/** Somebody on the staff who can't get in yet, for whoever invites them. */
export async function NotInYet({ person: { id, schoolId } }: Pick<ReadPerson, "person">) {
  const waiting = await getStaffToInvite({ schoolId });

  const own =
    waiting.status === "ready" ? waiting.data.find(({ personId }) => personId === id) : null;

  return own ? (
    <InviteAgain emails={own.emails} personId={id} schoolId={schoolId} until={own.until} />
  ) : null;
}

/** Whoever gives jobs also says that somebody doesn't work here anymore. */
export function Leaving({ areas, person }: Pick<ReadPerson, "areas" | "person">) {
  return person.jobs.length > 0 && areas.roles === "change" ? (
    <LeaveStaff person={{ id: person.id, name: person.name }} schoolId={person.schoolId} />
  ) : null;
}

import { StaffJobs } from "@/components/people/staff-jobs";
import { type ReadPerson } from "@/lib/read-person";
import { getTeachingChoices } from "@zoonk/core/schools/classes/get-classes";
import { getRoles } from "@zoonk/core/schools/roles/get-access";
import { useRoleName } from "../people/role-name";

type Roles = Extract<Awaited<ReturnType<typeof getRoles>>, { status: "ready" }>["data"]["roles"];

function Jobs({
  roles,
  ...props
}: Omit<React.ComponentProps<typeof StaffJobs>, "roles"> & { roles: Roles }) {
  const nameRole = useRoleName();

  return (
    <StaffJobs
      {...props}
      roles={roles.map(({ name, reach, role }) => ({ name: name ?? nameRole(role), reach, role }))}
    />
  );
}

/** What somebody teaches and their other jobs, with what whoever gives jobs may change about them. */
export async function JobsPart({ read: { areas, person } }: { read: ReadPerson }) {
  const { id, jobs, name, schoolId } = person;
  const canGive = areas.roles === "change";
  const canTeach = areas.classes === "change";

  const [choices, roles] = await Promise.all([
    canGive || canTeach ? getTeachingChoices({ schoolId }) : null,
    canGive ? getRoles({ schoolId }) : null,
  ]);

  return (
    <Jobs
      canGive={canGive}
      canTeach={canTeach}
      choices={choices?.status === "ready" ? choices.data.classes : []}
      jobs={jobs}
      person={{ id, name }}
      roles={roles?.status === "ready" ? roles.data.roles : []}
      schoolId={schoolId}
    />
  );
}

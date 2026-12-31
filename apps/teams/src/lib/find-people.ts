import "server-only";
import { readTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { listPeople } from "@zoonk/core/teams/people/list-people";
import { type PersonLook } from "@zoonk/core/teams/people/person-look-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";

/** `isInside`: only whoever has a place there today, for what somebody still outside would be refused. */
export async function findPeople({
  company,
  search,
  ...only
}: {
  company: Unchecked<string>;
  isInside?: true;
  search: Unchecked<string>;
}): Promise<{ id: string; look: PersonLook; name: string }[] | null> {
  if (typeof company !== "string" || typeof search !== "string") {
    return null;
  }

  const found = await readTeams(listPeople, { company, input: { ...only, search } });

  return found.status === "ready"
    ? found.data.people.map(({ id, look, name }) => ({ id, look, name }))
    : null;
}

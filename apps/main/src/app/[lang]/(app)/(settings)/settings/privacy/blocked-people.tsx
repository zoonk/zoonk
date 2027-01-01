import { listBlockedPeople } from "@zoonk/core/people/safety/block";
import { BlockedPeopleSection } from "@zoonk/learner-web/people/blocked-people-section";

export async function BlockedPeople() {
  const blocked = await listBlockedPeople();

  return blocked.status === "ready" && blocked.people.length > 0 ? (
    <BlockedPeopleSection people={blocked.people} />
  ) : null;
}

import { randomUUID } from "node:crypto";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { type RoleInput } from "../people/profile/inputs";
import { addPageRole } from "../people/profile/roles";
import { setPageVisibility } from "../people/profile/visibility";
import { mockSession } from "./mock-session";

/** Somebody signed in with a public page, and a job on it that's switched off. */
export async function hiddenRoleFixture(job: RoleInput) {
  const person = await personFixture();
  mockSession(person.id);
  const id = randomUUID();
  await addPageRole({ ...job, id });
  await setPageVisibility({ id, isShown: false, section: "roles" });
  return { id, person };
}

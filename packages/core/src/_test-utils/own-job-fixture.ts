import { randomUUID } from "node:crypto";
import { personFixture } from "@zoonk/testing/fixtures/people";
import { type RoleInput } from "../people/profile/inputs";
import { addPageRole } from "../people/profile/roles";
import { setPageVisibility } from "../people/profile/visibility";
import { mockSession } from "./mock-session";

export const OWN_JOB: RoleInput = {
  ended: null,
  isCurrent: true,
  kind: "work",
  line: null,
  organizationId: null,
  placeName: "Real Hospital Português",
  started: { month: 3, year: 2022 },
  title: "Nursing technician",
};

/** A job on somebody's public page, switched off. */
export async function hiddenJobFixture() {
  const person = await personFixture();
  mockSession(person.id);
  const id = randomUUID();
  await addPageRole({ ...OWN_JOB, id });
  await setPageVisibility({ id, isShown: false, section: "roles" });
  return { id, person };
}

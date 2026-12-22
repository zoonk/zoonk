import { type getSession as GetSession } from "@zoonk/core/users/get-session";
import { vi } from "vitest";

export const getSession = vi.fn<typeof GetSession>();
export const getMemberSession = vi.fn();

/** On Zoonk's own hosts, the account is the learner. */
export function getLearnerSession() {
  return getSession();
}

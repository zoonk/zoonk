import "server-only";
import { STAFF_PROPOSE_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type KeptTrainings, keepOurTrainings } from "../teams/required/keep-our-trainings";
import { getStaffActor } from "./get-staff-actor";

export type KeptLawCourses =
  | ({ status: "ready" } & KeptTrainings)
  | { status: "forbidden" | "missingScope" | "unauthorized" };

/**
 * What the daily round does first, for whoever sends the lessons of a law that came with today's release. It
 * needs the login that sends them.
 */
export async function keepLawCourses(): Promise<KeptLawCourses> {
  const { status } = await getStaffActor(STAFF_PROPOSE_SCOPE);
  return status === "ready" ? { ...(await keepOurTrainings()), status } : { status };
}

import "server-only";
import { type CurrentSchool } from "@/lib/current-school";
import { getAbsences, getFamilyRequests } from "@zoonk/core/schools/absences/get-absences";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { type MyStep } from "../my-steps";
import { type WaitingSchool } from "../use-waiting-lines";
import { type LeaderFacts } from "./leader-day";

/** The children away and what families asked, of the school that's open. Neither is asked for when none waits. */
export async function readLeader({
  current: { school },
  day,
  schools,
  steps,
  tests,
}: {
  current: CurrentSchool;
  day: SchoolDay | null;
  schools: readonly WaitingSchool[];
  steps: readonly MyStep[];
  tests: LeaderFacts["tests"];
}): Promise<Omit<LeaderFacts, "counts">> {
  const { id: schoolId } = school;
  const own = schools.find(({ id }) => id === schoolId);

  const [absences, requests] = await Promise.all([
    own && own.absent.count > 0 ? getAbsences({ schoolId }) : null,
    own && own.families.count > 0 ? getFamilyRequests({ schoolId }) : null,
  ]);

  return {
    away: absences?.status === "ready" ? absences.data : null,
    day,
    requests: requests?.status === "ready" ? requests.data : [],
    schoolId,
    schools,
    steps,
    tests,
  };
}

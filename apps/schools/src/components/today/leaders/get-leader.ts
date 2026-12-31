import "server-only";
import { getCurrentSchool } from "@/lib/current-school";
import { getTestsLeft } from "@zoonk/core/schools/rounds/get-round";
import { getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { readWaiting, withOwnDay } from "../read-waiting";
import { readLeader } from "./read-leader";

/** Everything that waits for whoever runs a school, for the page that lists all of it. Null outside any school. */
export async function getLeader() {
  const [mine, current] = await Promise.all([getMySchools(), getCurrentSchool()]);

  if (!mine || !current) {
    return null;
  }

  const [{ counts, day, schools, steps }, tests] = await Promise.all([
    readWaiting(mine),
    current.areas.rounds ? getTestsLeft(current.school.id) : null,
  ]);

  const facts = await readLeader({
    current,
    day,
    schools: withOwnDay({
      goneHelper: null,
      ownClassIds: new Set(),
      schoolId: current.school.id,
      schools,
    }),
    steps,
    tests: tests?.status === "ready" ? tests.data.tests : [],
  });

  return { ...facts, counts };
}

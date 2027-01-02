import { type CurrentSchool } from "@/lib/current-school";
import { Suspense } from "react";
import { FirstDay } from "../first-day";
import { LeaderDay } from "./leader-day";
import { readLeader } from "./read-leader";

/** Today for whoever runs the school and has no class of their own there. */
export async function LeaderToday({
  asOf,
  counts,
  firstDay,
  ...asked
}: Parameters<typeof readLeader>[0] &
  Pick<React.ComponentProps<typeof LeaderDay>, "asOf" | "counts"> & {
    current: CurrentSchool;
    /** What's left to set up in a new school, which takes the place of a calm day. */
    firstDay: React.ComponentProps<typeof FirstDay>["facts"] | null;
  }) {
  const { areas, school } = asked.current;

  const leader = {
    ...(await readLeader(asked)),
    asOf,
    hasFamilies: school.hasFamilies,
    mayTake: areas.attendance === "change",
    start: firstDay && <FirstDay facts={firstDay} isBusy={false} schoolId={school.id} />,
  };

  // What's kept shows at once, and what never is joins it a moment later.
  return (
    <Suspense fallback={<LeaderDay {...leader} counts={null} />}>
      <LeaderDay {...leader} counts={counts} />
    </Suspense>
  );
}

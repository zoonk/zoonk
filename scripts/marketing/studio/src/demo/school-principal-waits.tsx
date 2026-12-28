"use client";

import { AlsoWaiting } from "@/components/today/also-waiting";
import { useWaitingLines } from "@/components/today/use-waiting-lines";
import { WaitingCard } from "@/components/today/waiting-card";
import { TODAY, toId, useCast } from "./school-data";

const NOW = `${TODAY}T09:30:00.000Z`;
const FAMILIES = 2;
/** By their place in the cast, and one of who's away in the day under it. */
const AWAY = 7;

/** What waits for a principal at half past nine: the child nobody has heard from comes first. */
export function PrincipalWaits() {
  const { look, students } = useCast();

  const [first, ...others] = useWaitingLines({
    counts: null,
    now: Date.parse(NOW),
    schools: [
      {
        absent: { count: 1, isAlarm: false, only: { className: "7A", name: students[AWAY] ?? "" } },
        crest: look,
        families: { count: FAMILIES, only: null, today: TODAY },
        goneHelper: null,
        guessedAt: [],
        id: toId(1),
        joinAsks: [],
        late: [],
        lockedOut: [],
        notTaken: { today: "", untaken: [] },
        plansToRead: 0,
        reads: "lead",
        townAsks: [],
      },
    ],
  });

  return (
    <>
      {first && <WaitingCard line={first} />}
      <AlsoWaiting
        fixedTests={[]}
        isAlone={false}
        lines={others}
        newcomers={[]}
        news={[]}
        toCheck={[]}
        untaken={[]}
      />
    </>
  );
}

"use client";

import { AlsoWaiting } from "@/components/today/also-waiting";
import { useWaitingLines } from "@/components/today/use-waiting-lines";
import { WaitingCard } from "@/components/today/waiting-card";
import { TODAY, toId } from "./school-data";
import { SCHOOLS } from "./school-frame";

const NOW = `${TODAY}T09:30:00.000Z`;
const FAMILIES = 2;

/** What waits for a principal at half past nine: the child nobody has heard from comes first. */
export function PrincipalWaits() {
  const [first, ...others] = useWaitingLines({
    counts: null,
    now: Date.parse(NOW),
    schools: [
      {
        absent: { count: 1, isAlarm: false },
        crest: { ...SCHOOLS.riverbend, crestUrl: null },
        families: FAMILIES,
        goneHelper: null,
        guessedAt: [],
        id: toId(1),
        joinAsks: [],
        late: [],
        lockedOut: [],
        notTaken: {
          today: TODAY,
          untaken: ["7C", "8B"].map((className, index) => ({
            classId: toId(index + 1),
            className,
            lateAt: NOW,
            slot: 1,
            teacher: null,
          })),
        },
        plansToRead: 0,
        reads: "lead",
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

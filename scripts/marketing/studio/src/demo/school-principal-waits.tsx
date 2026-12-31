"use client";

import { WaitingCards } from "@/components/look/waiting-cards";
import { LineCover } from "@/components/today/day-cover";
import { useWaitingLines } from "@/components/today/use-waiting-lines";
import { useWaitingThings } from "@/components/today/use-waiting-things";
import { CoverShelf } from "@zoonk/learn/_components/cover";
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

  const things = useWaitingThings({
    crestOf: () => null,
    dayAt: () => TODAY,
    lines: others,
    meetings: [],
    news: [],
    onFinish: () => null,
    owed: [],
    stuck: [],
    today: { fixedTests: [], newcomers: [], toCheck: [] },
    unsaid: [],
  });

  return (
    <CoverShelf>
      {first && <LineCover line={first} />}
      <WaitingCards moreHref="/today" things={things} />
    </CoverShelf>
  );
}

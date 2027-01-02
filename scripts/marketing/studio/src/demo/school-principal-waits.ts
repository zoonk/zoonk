import { type LeaderDay } from "@/components/today/leaders/leader-day";
import { TODAY, toId } from "./school-data";

const FAMILIES = 2;
/** By their place in the cast, and one of who's away in the day under it. */
const AWAY = 7;
const SCHOOL_ID = toId(1);
const AT = `${TODAY}T09:05:00.000Z`;

type Waits = Omit<
  React.ComponentProps<typeof LeaderDay>,
  "asOf" | "day" | "hasFamilies" | "mayTake" | "start"
>;

/** What waits for a principal at half past nine: the child nobody has heard from comes first. */
export function getPrincipalWaits({
  look,
  students,
}: {
  look: Waits["schools"][number]["crest"];
  students: readonly string[];
}): Waits {
  const name = students[AWAY] ?? "";
  const [firstName = name] = name.split(" ");

  return {
    away: {
      absences: [
        {
          absenceId: toId(AWAY),
          calls: [],
          classId: toId(3),
          className: "7A",
          day: TODAY,
          firstName,
          gradeKey: null,
          heard: [],
          here: null,
          initials: "",
          lastSeenAt: null,
          name,
          personId: toId(AWAY),
          phones: [],
          state: "unreached",
          steps: 1,
          story: [
            { adult: null, at: AT, by: null, byId: null, choice: null, step: "away", words: null },
          ],
        },
      ],
      timeZone: "UTC",
      today: TODAY,
    },
    counts: null,
    requests: [],
    schoolId: SCHOOL_ID,
    schools: [
      {
        absent: { count: 1, isAlarm: false, only: { className: "7A", name } },
        crest: look,
        families: { count: FAMILIES, only: null, today: TODAY },
        goneHelper: null,
        guessedAt: [],
        id: SCHOOL_ID,
        joinAsks: [],
        late: [],
        lockedOut: [],
        notTaken: { today: "", untaken: [] },
        plansToRead: 0,
        reads: "lead",
        townAsks: [],
      },
    ],
    steps: [],
    tests: [],
  };
}

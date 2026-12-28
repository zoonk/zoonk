import "server-only";
import { canKeepClasses } from "@/lib/can-open";
import { getAlarms, getFamilyRequests } from "@zoonk/core/schools/absences/get-absences";
import { getMySteps } from "@zoonk/core/schools/attention/get-talks";
import { getJoinAsks } from "@zoonk/core/schools/invitations/get-join-asks";
import { getLockedOut } from "@zoonk/core/schools/keys/get-class-keys";
import { getLateChanges } from "@zoonk/core/schools/late/get-late-changes";
import { getMyAreas, type getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { getPlansToRead } from "@zoonk/core/schools/teaching/get-plans-to-read";
import { getFamiliesWaiting, getSchoolDay } from "@zoonk/core/schools/today/get-school-day";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { getSeenTown } from "@zoonk/core/schools/town/get-town";
import { readTalkCount } from "../attention/read-talk-count";
import { readAskCount } from "../safety/read-talk";
import { type MyStep } from "./my-steps";
import { type PrivateCount } from "./use-private-counts";
import { type WaitingSchool } from "./use-waiting-lines";

type Mine = NonNullable<Awaited<ReturnType<typeof getMySchools>>>;

/** The school's whole day, for whoever has all of it. A teacher alone has it in their own class already. */
async function readDay({ id, kind }: Mine["schools"][number]): Promise<SchoolDay | null> {
  const answer = kind === "school" ? await getSchoolDay({ schoolId: id }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

/** The current school's day is on the page itself, and any other's says here which classes are late. */
function listUntaken(day: SchoolDay | null): WaitingSchool["notTaken"] {
  return {
    today: day?.today ?? "",
    untaken:
      day?.day === day?.today
        ? (day?.classes ?? []).flatMap(({ id: classId, name: className, untaken }) =>
            untaken.map(({ lateAt, slot }) => ({ classId, className, lateAt, slot })),
          )
        : [],
  };
}

/** Plans waiting for whoever looks after the school's classes. */
async function countPlans(schoolId: string): Promise<number> {
  const answer = await getPlansToRead({ schoolId });
  return answer.status === "ready" ? answer.data.length : 0;
}

async function readLate(schoolId: string): Promise<WaitingSchool["late"]> {
  const answer = await getLateChanges({ schoolId });

  return answer.status === "ready"
    ? answer.data.map(({ by, className }) => ({ by, className }))
    : [];
}

/** Towns that wait for a yes or a no. */
async function readTownAsks(schoolId: string): Promise<WaitingSchool["townAsks"]> {
  const answer = await getSeenTown(schoolId);

  return answer.status === "ready" && !answer.data.town
    ? answer.data.asks.filter(({ saidNo, saidYes }) => !saidNo && !saidYes)
    : [];
}

/** What families and the class's attendance left for whoever answers for a whole school. */
async function readFamilies(schoolId: string): Promise<Pick<WaitingSchool, "absent" | "families">> {
  const [alarms, requests, waiting] = await Promise.all([
    getAlarms({ schoolId }),
    getFamilyRequests({ schoolId }),
    getFamiliesWaiting({ schoolId }),
  ]);

  const families = waiting.status === "ready" ? waiting.data : null;
  const asked = requests.status === "ready" ? requests.data.length : 0;
  const missing = alarms.status === "ready" ? alarms.data.alarms.length : 0;

  return {
    absent: {
      count: missing + (alarms.status === "ready" ? alarms.data.waiting : 0),
      isAlarm: missing > 0,
      only: alarms.status === "ready" ? alarms.data.only : null,
    },
    families: {
      count: asked + (families?.families ?? 0),
      only: asked === 0 && families?.waiting.length === 1 ? (families.waiting[0] ?? null) : null,
      today: families?.today ?? "",
    },
  };
}

type Answers = { answers: boolean; id: string; talks: boolean };

async function readCounts(schools: readonly Answers[]): Promise<PrivateCount[]> {
  return Promise.all(
    schools.map(async ({ answers, id: schoolId, talks }) => {
      const [asks, waiting] = await Promise.all([
        answers ? readAskCount(schoolId) : 0,
        talks ? readTalkCount(schoolId) : 0,
      ]);

      return { asks, schoolId, talks: waiting };
    }),
  );
}

/** An office and a coordinator read the same page in the order of their own work. */
function getOrder(roles: Mine["schools"][number]["roles"]): WaitingSchool["reads"] {
  const own = new Set(roles.map(({ role }) => role));

  if (own.has("principal")) {
    return "lead";
  }

  if (own.has("coordinator")) {
    return "coordinator";
  }

  return own.has("office") ? "office" : "lead";
}

/** What waits for this person at every school they work at, and the day of the one the menu shows. */
export async function readWaiting(mine: Mine): Promise<{
  counts: Promise<PrivateCount[]> | null;
  day: SchoolDay | null;
  schools: WaitingSchool[];
  /** What the weekly talk left with this person. */
  steps: MyStep[];
}> {
  const working = mine.schools.filter(({ roles }) => roles.length > 0);

  const areas = await Promise.all(working.map(({ id }) => getMyAreas({ schoolId: id })));

  const counted = working
    .map(({ id }, index) => ({
      answers: areas[index]?.asks !== undefined,
      id,
      talks: areas[index]?.care === "change",
    }))
    .filter(({ answers, talks }) => answers || talks);

  const counts = counted.length > 0 ? readCounts(counted) : null;

  const [lockedOut, days, families, late, plans, joinAsks, townAsks, steps] = await Promise.all([
    getLockedOut(),
    Promise.all(working.map((school) => readDay(school))),
    Promise.all(working.map(({ id }) => readFamilies(id))),
    Promise.all(working.map(({ id }) => readLate(id))),
    Promise.all(
      working.map(async ({ id }, index) => {
        const own = areas[index];
        return own && canKeepClasses(own) ? countPlans(id) : 0;
      }),
    ),
    Promise.all(
      working.map(async ({ id }, index) =>
        areas[index]?.roles === "change" ? getJoinAsks({ schoolId: id }) : [],
      ),
    ),
    Promise.all(
      working.map(async ({ id, kind }, index) =>
        kind === "school" && areas[index]?.roles === "change" ? readTownAsks(id) : [],
      ),
    ),
    Promise.all(
      working
        .filter((_, index) => areas[index]?.notes === "change")
        .map(({ id }) => getMySteps({ schoolId: id })),
    ),
  ]);

  const { guessedAt, students } =
    lockedOut.status === "ready" ? lockedOut.data : { guessedAt: [], students: [] };

  return {
    counts,
    day: days[working.findIndex(({ id }) => id === mine.current?.id)] ?? null,
    schools: working.map(({ color, crestUrl, id, name, roles }, index) => ({
      absent: families[index]?.absent ?? { count: 0, isAlarm: false, only: null },
      crest: { color, crestUrl, name },
      families: families[index]?.families ?? { count: 0, only: null, today: "" },
      goneHelper: null,
      guessedAt: guessedAt.filter(({ schoolId }) => schoolId === id),
      id,
      joinAsks: (joinAsks[index] ?? []).map((ask) => ({ id: ask.id, name: ask.name })),
      late: late[index] ?? [],
      lockedOut: students.filter(({ schoolId }) => schoolId === id),
      notTaken:
        id === mine.current?.id ? { today: "", untaken: [] } : listUntaken(days[index] ?? null),
      plansToRead: plans[index] ?? 0,
      reads: getOrder(roles),
      townAsks: townAsks[index] ?? [],
    })),
    steps: steps.flatMap((answer) => (answer.status === "ready" ? answer.data.steps : [])),
  };
}

/** The same schools, once the person's own day and their school's first one are here too. */
export function withOwnDay({
  goneHelper,
  ownClassIds,
  schoolId,
  schools,
}: {
  /** At the school they have open, for whoever runs it. */
  goneHelper: string | null;
  /** Classes whose attendance is already in their own day. */
  ownClassIds: ReadonlySet<string>;
  schoolId: string;
  schools: readonly WaitingSchool[];
}): WaitingSchool[] {
  return schools.map((school) => ({
    ...school,
    goneHelper: school.id === schoolId ? goneHelper : null,
    notTaken: {
      ...school.notTaken,
      untaken: school.notTaken.untaken.filter(({ classId }) => !ownClassIds.has(classId)),
    },
  }));
}

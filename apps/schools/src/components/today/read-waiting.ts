import "server-only";
import { getLockedOut } from "@zoonk/core/schools/keys/get-class-keys";
import { getMyAreas, type getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { getSchoolDay } from "@zoonk/core/schools/today/get-school-day";
import { type SchoolDay } from "@zoonk/core/schools/today/see-school-day";
import { readAskCount } from "../safety/read-talk";
import { type AskCount } from "./use-ask-counts";
import { type WaitingSchool } from "./use-waiting-lines";

type Mine = NonNullable<Awaited<ReturnType<typeof getMySchools>>>;

/** The school's whole day, for whoever has all of it. A teacher alone has it in their own class already. */
async function readDay({ id, kind }: Mine["schools"][number]): Promise<SchoolDay | null> {
  const answer = kind === "school" ? await getSchoolDay({ schoolId: id }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

async function readAsks(schoolIds: readonly string[]): Promise<AskCount[]> {
  return Promise.all(
    schoolIds.map(async (schoolId) => ({ schoolId, waiting: await readAskCount(schoolId) })),
  );
}

/** What waits for this person at every school they work at, and the day of the one the menu shows. */
export async function readWaiting({
  goneHelper,
  mine,
  ownClassIds,
}: {
  /** At the current school, for whoever runs it. */
  goneHelper: string | null;
  mine: Mine;
  /** Classes whose attendance is already in their own day. */
  ownClassIds: ReadonlySet<string>;
}): Promise<{ asks: Promise<AskCount[]> | null; day: SchoolDay | null; schools: WaitingSchool[] }> {
  const working = mine.schools.filter(({ roles }) => roles.length > 0);

  const [lockedOut, days, areas] = await Promise.all([
    getLockedOut(),
    Promise.all(working.map((school) => readDay(school))),
    Promise.all(working.map(({ id }) => getMyAreas({ schoolId: id }))),
  ]);

  const { guessedAt, students } =
    lockedOut.status === "ready" ? lockedOut.data : { guessedAt: [], students: [] };

  const answering = working.filter((_, index) => areas[index]?.asks).map(({ id }) => id);

  return {
    asks: answering.length > 0 ? readAsks(answering) : null,
    day: days[working.findIndex(({ id }) => id === mine.current?.id)] ?? null,
    schools: working.map(({ color, crestUrl, id, name, roles }, index) => ({
      crest: { color, crestUrl, name },
      goneHelper: id === mine.current?.id ? goneHelper : null,
      guessedAt: guessedAt.filter(({ schoolId }) => schoolId === id),
      id,
      lockedOut: students.filter(({ schoolId }) => schoolId === id),
      notTaken: {
        today: days[index]?.today ?? "",
        untaken: (days[index]?.untaken ?? []).filter(({ classId }) => !ownClassIds.has(classId)),
      },
      reads: roles.every(({ role }) => role === "office") ? "office" : "lead",
    })),
  };
}

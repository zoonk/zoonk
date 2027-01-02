import "server-only";
import { type CurrentSchool } from "@/lib/current-school";
import { getToday } from "@zoonk/core/schools/day/get-day";
import { getStuckToday } from "@zoonk/core/schools/day/get-stuck-today";
import { getFirstDay } from "@zoonk/core/schools/schools/get-school-start";
import { type getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { listComingLessons } from "@zoonk/core/schools/teaching/get-plan-list";
import { getPlanNews } from "@zoonk/core/schools/teaching/plan-news";
import { readWaiting, withOwnDay } from "./read-waiting";

/** What's left to set up, for whoever sets this school up. */
async function readFirstDay(current: CurrentSchool) {
  const { areas, school } = current;
  // Once a plan is over nothing can be changed, and whoever could still hears of it.
  const answer = areas.settings ? await getFirstDay({ schoolId: school.id }) : null;
  return answer?.status === "ready" ? answer.data : null;
}

/** A teacher's day, and what their classes could do next. */
async function readTeacher() {
  const answer = await getToday();
  const teaches = answer.status === "ready" && answer.data.hasClasses;

  const [coming, news] = teaches
    ? await Promise.all([listComingLessons(), getPlanNews()])
    : [[], []];

  return { answer, coming, news, stuck: teaches ? getStuckToday() : null };
}

/** Somebody's own classes and all that waits for them, in every school they work at. Null for whoever isn't in one. */
export async function readOwnDay({
  current,
  mine,
}: {
  current: CurrentSchool | null;
  mine: NonNullable<Awaited<ReturnType<typeof getMySchools>>> | null;
}) {
  if (!current || !mine) {
    return null;
  }

  const [{ answer, coming, news, stuck }, facts, waiting] = await Promise.all([
    readTeacher(),
    readFirstDay(current),
    readWaiting(mine),
  ]);

  if (answer.status !== "ready") {
    return null;
  }

  const { counts, day, steps } = waiting;

  return {
    day,
    facts,
    own: {
      coming,
      counts,
      news,
      schools: withOwnDay({
        goneHelper: facts?.needsHelperFor ?? null,
        ownClassIds: new Set(
          answer.data.meetings.flatMap(({ classId, roll }) => (roll ? [classId] : [])),
        ),
        schoolId: current.school.id,
        schools: waiting.schools,
      }),
      stuck,
      today: answer.data,
    },
    steps,
  };
}

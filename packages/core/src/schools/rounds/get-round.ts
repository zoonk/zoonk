import "server-only";
import { cacheLife } from "next/cache";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { listRoundCopies } from "./list-copies";
import { listRoundRooms } from "./list-rooms";
import { listClassesOf, readProgress } from "./round-progress";
import { type SeenRound, type SeenRoundTest, seeRound, seeRoundTest } from "./see-round";
import { type RunningRounds, seeRounds } from "./see-rounds";

export type RoundPage = {
  /** How many classes get it as it is now. */
  classes: number;
  progress: ReturnType<typeof readProgress> | null;
  round: SeenRound;
  /** The grades and subjects some class has, and how many. */
  rooms: { classes: number; gradeKey: string; subjectKey: string }[];
  schools: { id: string; name: string }[];
  /** Questions teachers say have a wrong key, each with how many classes said so. */
  wrongKeys: { classes: number; questionId: string; roundTestId: string }[];
};

/** Every grade and subject some class of the office's has. */
function countRooms(
  round: SeenRound,
  classes: Parameters<typeof listClassesOf>[1]["classes"],
): RoundPage["rooms"] {
  const own = classes.filter(
    ({ schoolId }) => round.forSchoolIds.length === 0 || round.forSchoolIds.includes(schoolId),
  );

  return round.grades.flatMap(({ key: gradeKey, subjects }) =>
    subjects.flatMap(({ key: subjectKey }) => {
      const count = own.filter(
        ({ gradeKeys, subjectKeys }) =>
          gradeKeys.includes(gradeKey) && subjectKeys.includes(subjectKey),
      ).length;

      return count > 0 ? [{ classes: count, gradeKey, subjectKey }] : [];
    }),
  );
}

/** A round with the classes it's for. How far each is goes stale in a minute, since schools move without its office. */
export async function getRound(roundId: string): Promise<SchoolAnswer<RoundPage | null>> {
  "use cache: private";
  cacheLife("minutes");

  const answer = await askSchool(seeRound, { roundId });

  if (answer.status !== "ready" || !answer.data) {
    return answer.status === "ready" ? { data: null, status: "ready" } : answer;
  }

  const { data: round } = answer;
  const { firstDay, isGiven, lastDay, schoolId } = round;
  const days = firstDay && lastDay ? { firstDay, lastDay } : null;

  const [rooms, copies] = await Promise.all([
    askSchool(listRoundRooms, { days, schoolId }),
    isGiven ? askSchool(listRoundCopies, { roundId }) : null,
  ]);

  if (rooms.status !== "ready") {
    return rooms;
  }

  const own = copies?.status === "ready" ? copies.data.copies : [];

  const told = Map.groupBy(
    own.flatMap(({ roundTestId, saysWrong }) =>
      saysWrong.map(({ questionId }) => ({ questionId, roundTestId })),
    ),
    ({ questionId, roundTestId }) => `${roundTestId}:${questionId}`,
  );

  return {
    data: {
      classes: listClassesOf(round, rooms.data).length,
      progress: isGiven ? readProgress({ copies: own, rooms: rooms.data, round }) : null,
      rooms: countRooms(round, rooms.data.classes),
      round,
      schools: rooms.data.schools,
      wrongKeys: [...told.values()].flatMap(([first, ...more]) =>
        first ? [{ ...first, classes: more.length + 1 }] : [],
      ),
    },
    status: "ready",
  };
}

export async function getRoundTest(
  roundTestId: string,
): Promise<SchoolAnswer<SeenRoundTest | null>> {
  "use cache: private";

  return askSchool(seeRoundTest, { roundTestId });
}

/** What a town's schools are taking now, each with how far it is. Null when there's nothing. */
export async function getRoundsUnderWay(
  schoolId: string,
): Promise<{ pages: RoundPage[]; rounds: RunningRounds } | null> {
  const answer = await getRunningRounds(schoolId);

  if (answer.status !== "ready" || answer.data.running.length === 0) {
    return null;
  }

  const seen = await Promise.all(answer.data.running.map(({ id }) => getRound(id)));

  return {
    pages: seen.flatMap((one) => (one.status === "ready" && one.data ? [one.data] : [])),
    rounds: answer.data,
  };
}

export async function getRunningRounds(schoolId: string): Promise<SchoolAnswer<RunningRounds>> {
  "use cache: private";

  return askSchool(seeRounds, { schoolId });
}

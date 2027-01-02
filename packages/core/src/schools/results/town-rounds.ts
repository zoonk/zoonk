import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolReach } from "../access/reach";
import { type SchoolFacts } from "../access/school-facts";
import { readRoundQuestions } from "../rounds/round-rules";
import { isWindowOver } from "../tests/may-read-results";
import { type AskedTwice, pairQuestions } from "./pair-questions";
import { type TownSquare } from "./read-town-counts";

export type RoundTestToRead = TownSquare & {
  /** The same grade and subject in the round before. */
  beforeId: string | null;
  id: string;
  pairs: AskedTwice[];
};

/** The tests a town gave whose last day is over in every one of its schools, the newest first. */
export async function listRoundsOver({
  now,
  reach,
  schools,
  townId,
}: {
  now: Date;
  reach: SchoolReach;
  /** The town and its schools. */
  schools: readonly SchoolFacts[];
  townId: string;
}) {
  const rounds = await reach.testRounds.findMany({
    columns: { beforeId: true, forSchoolIds: true, id: true, lastDay: true, title: true },
    orderBy: { lastDay: "desc" },
    where: { givenAt: { isNotNull: true }, lastDay: { isNotNull: true }, schoolId: townId },
  });

  const over = rounds.filter(
    ({ lastDay }) =>
      lastDay &&
      schools.every(({ timeZone }) => isWindowOver({ lastDay: toIsoDay(lastDay), now, timeZone })),
  );

  const ids = new Set(over.map(({ id }) => id));

  // What moved since one that some still take would say how it went.
  return over.map((round) => ({
    ...round,
    beforeId: round.beforeId && ids.has(round.beforeId) ? round.beforeId : null,
  }));
}

/** What a round asked, with the questions the one before asked too when somebody wants to know what moved. */
export async function listRoundTests({
  isClose,
  reach,
  round: { beforeId, id: roundId },
  square,
}: {
  isClose: boolean;
  reach: SchoolReach;
  round: { beforeId: string | null; id: string };
  square: TownSquare | null;
}): Promise<RoundTestToRead[]> {
  const roundIds = beforeId && isClose ? [roundId, beforeId] : [roundId];

  const rows = await reach.roundTests.findMany({
    columns: { gradeKey: true, id: true, roundId: true, subjectKey: true },
    where: { roundId: { in: roundIds }, ...square },
  });

  const contents = isClose
    ? await reach.roundTests.findMany({
        columns: { content: true, id: true },
        where: { id: { in: rows.map(({ id }) => id) } },
      })
    : [];

  const asked = new Map(contents.map(({ content, id }) => [id, content]));

  return rows
    .filter((row) => row.roundId === roundId)
    .map(({ gradeKey, id, subjectKey }) => {
      const before = rows.find(
        (row) =>
          row.roundId === beforeId && row.gradeKey === gradeKey && row.subjectKey === subjectKey,
      );

      return {
        beforeId: before?.id ?? null,
        gradeKey,
        id,
        pairs:
          before && isClose
            ? pairQuestions({
                before: readRoundQuestions(asked.get(before.id)),
                now: readRoundQuestions(asked.get(id)),
              })
            : [],
        subjectKey,
      };
    });
}

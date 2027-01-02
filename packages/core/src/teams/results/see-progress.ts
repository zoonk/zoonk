import { type Filter, db, tables } from "@zoonk/db";
import { daysBetween } from "@zoonk/utils/calendar-day";
import "server-only";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { type GivenTo } from "../giving/_utils/give-contract";
import { lawGivingSchema, readLawGiving } from "../giving/_utils/law-giving";
import { reachedWhere } from "../giving/_utils/reach-people";
import { findFeedback } from "../notes/find-notes";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { readPictures } from "../pictures/read-pictures";
import { readCoverage } from "../required/_utils/coverage";
import { takesClass } from "../required/_utils/takes-class";
import { findTaughtInPerson } from "../work/find-taught-in-person";
import { countByTeam, teamCountSchema } from "./_utils/count-by-team";
import { courseWorkSchema, describePeople } from "./_utils/describe-people";
import { findNews, findTraining } from "./_utils/find-training";
import { readTopics } from "./_utils/read-topics";
import { findEverybodysDay, findToRemind } from "./_utils/whose-day";
import { countStates, getCourseStates } from "./_utils/work-state";
import { maySayStillRight } from "./say-still-right";

const HERE = { person: { leftOn: { isNull: true } } } satisfies Filter<"teamsWorks">;

const GOING_MINUTES = 15;

/**
 * More faces than these are a wall nobody reads, so their teams are shown.
 * @internal
 */
export const MOST_FACES = 30;

const NAMED = 2;

async function isStillGoing(
  client: PeopleDb,
  { now, trainingId }: { now: Date; trainingId: string },
): Promise<boolean> {
  const given = await client.query.teamsAssignments.findMany({
    where: {
      createdAt: { gt: new Date(now.getTime() - GOING_MINUTES * MS_PER_MINUTE) },
      pathId: { isNull: true },
      stoppedAt: { isNull: true },
      trainingId,
    },
    with: { targets: true },
  });

  if (given.length === 0) {
    return false;
  }

  const targets = given.flatMap((assignment) => assignment.targets);

  const to: GivenTo = given.some(({ forEveryone }) => forEveryone)
    ? { kind: "everyone" }
    : {
        groupIds: targets.flatMap(({ groupId }) => groupId ?? []),
        kind: "some",
        personIds: targets.flatMap(({ personId }) => personId ?? []),
      };

  const { today } = await readToday(client, now);

  const without = await client.$count(
    tables.teamsPeople,
    matching.teamsPeople({
      ...reachedWhere(to),
      AND: [hereOn(today)],
      NOT: { works: { kind: "training", trainingId } },
    }),
  );

  return without > 0;
}

async function readNews(
  client: PeopleDb,
  { timeZone, trainingId }: { timeZone: string; trainingId: string },
) {
  const news = await findNews(client, trainingId);

  const works = news
    ? await client.query.teamsWorks.findMany({
        columns: { doneOn: true, personId: true, startedOn: true },
        where: { ...HERE, assignmentId: news.id },
      })
    : [];

  if (!news?.words || works.length === 0) {
    return null;
  }

  const { done, people } = countStates(works);
  const toldOn = getDateInTimeZone({ date: news.createdAt, timeZone });
  const last = new Date(Math.max(...works.map(({ doneOn }) => Number(doneOn))));

  return {
    days: done === people ? Math.max(0, daysBetween(toldOn, last)) : null,
    done,
    on: toldOn,
    people,
    words: news.words,
  };
}

export const seeProgress = defineTeamsRead({
  input: z.strictObject({ trainingId: uuidSchema() }),
  name: "seeProgress",
  needs: "leads",
  output: z.object({
    canTeach: z.boolean(),
    done: z
      .int()
      .describe(
        "People whose record of it is still good, wherever they took it, as in list_required",
      ),
    dueOn: z.date().nullable(),
    /** The day of everybody who still has it. Null where they have different ones. */
    dueTogetherOn: z.date().nullable(),
    /** The hardest first. Empty for fewer than five people. */
    hard: z.array(z.string()),
    /** Whether it helped, for five people or more. */
    helped: z.enum(["nearly", "notYet", "yes"]).nullable(),
    isGoing: z.boolean(),
    isInPerson: z
      .boolean()
      .describe("Only a person can teach it: there is nothing of it on a screen"),
    keeper: shownPersonSchema.extend({ canSay: z.boolean() }).nullable(),
    languages: z.array(z.string()),
    lawGiving: lawGivingSchema,
    news: z
      .object({
        days: z.int().nullable(),
        done: z.int(),
        /** The day they were told. */
        on: z.date(),
        people: z.int(),
        words: z.string(),
      })
      .nullable(),
    notYet: z.int().describe("People who haven't started what they have of it now"),
    people: z.int(),
    picture: lessonIconSchema.nullable(),
    /** For whoever keeps it right and whoever runs the company. */
    said: z.array(z.string()),
    started: z.int(),
    /** In place of `who` once they're too many to show, whoever is in no team last. */
    teams: z.array(teamCountSchema).nullable(),
    title: z.string(),
    /** Whoever a reminder is for now: how many, and the first of them by name. */
    toRemind: z.object({ names: z.array(z.string()), people: z.int() }),
    today: z.date(),
    trainingId: uuidSchema(),
    /** Everybody it counts, whoever has something left first. Null once `teams` says it. */
    who: z.array(courseWorkSchema).nullable(),
  }),
  reach: "people",
  run: async ({ actor, db: client, now }, { trainingId }) => {
    const { timeZone, today } = await readToday(client, now);

    const [training, coverage, topics, isGoing, news, inPerson] = await Promise.all([
      findTraining(client, trainingId),
      readCoverage(client, { today, trainingIds: [trainingId] }),
      readTopics(client, { actor, trainingId }),
      isStillGoing(client, { now, trainingId }),
      readNews(client, { timeZone, trainingId }),
      findTaughtInPerson(client, { trainingIds: [trainingId] }),
    ]);

    const { all, covered, done, missing } = coverage(trainingId);
    const waiting = missing.filter(({ excused }) => !excused);

    const stateOf = getCourseStates({ covered, missing });

    const [pictureOf, who, teams, lookOf] = await Promise.all([
      readPictures([training]),
      actor.seesNames && stateOf.size <= MOST_FACES
        ? describePeople(client, { stateOf, trainingId })
        : null,
      stateOf.size > MOST_FACES ? countByTeam(client, stateOf) : null,
      client.findLooks(training.keeper ? [training.keeper.id] : []),
    ]);

    const toRemind = findToRemind(missing, today).people;
    const days = waiting.flatMap(({ dueOn }) => dueOn?.getTime() ?? []);
    const started = waiting.filter(({ hasStarted }) => hasStarted).length;

    return {
      canTeach:
        training.state === "ready" &&
        training.cardId === null &&
        takesClass({ law: null, training }),
      done,
      dueOn: days.length > 0 ? new Date(Math.min(...days)) : null,
      dueTogetherOn: findEverybodysDay(waiting, today),
      hard: topics.hard,
      helped: topics.helped,
      isGoing,
      isInPerson: inPerson.has(trainingId),
      keeper: actor.seesNames
        ? training.keeper && {
            ...training.keeper,
            canSay:
              training.askKeeperOn !== null &&
              training.askKeeperOn <= today &&
              maySayStillRight(actor, training),
            look: lookOf(training.keeper.id),
          }
        : null,
      languages: training.editions.map(({ language }) => language),
      lawGiving: await readLawGiving(client, training),
      news,
      notYet: waiting.length - started,
      people: all,
      picture: pictureOf(training),
      said: await findFeedback(db, { actor, keeperId: training.keeperId, now, trainingId }),
      started,
      teams,
      title: training.title,
      toRemind: {
        names: actor.seesNames ? toRemind.slice(0, NAMED).map(({ name }) => name) : [],
        people: toRemind.length,
      },
      today,
      trainingId,
      who,
    };
  },
  tool: true,
});

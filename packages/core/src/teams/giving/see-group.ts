import { asc, tables } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { notThere } from "../access/teams-answer";
import { WORKS_THERE } from "../people/_utils/find-by-name";
import { LEADS_FIRST } from "../people/_utils/leads-first";
import { readToday } from "../people/_utils/read-today";
import { shownPersonSchema } from "../people/person-look-contract";
import { drawnPersonSchema, readDrawnPerson } from "../pictures/drawn-person";
import { PICTURED_SITUATION, PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { readCoverage } from "../required/_utils/coverage";
import { countStates } from "../results/_utils/work-state";

/** As many as fill a page, and as many again each time somebody asks for more. */
const FACES = 24;
const MOST_FACES = 2000;

const faceSchema = shownPersonSchema.extend({ leads: z.boolean() });

const givenSchema = z.object({
  dueInDays: z.int().nullable(),
  dueInMonths: z.int().nullable(),
  dueOn: z.date().nullable(),
  everyMonths: z.int().nullable(),
  forEveryone: z.boolean(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  kind: z.enum(["language", "meeting", "news", "situation", "task", "training"]),
  language: z.string().nullable(),
  /** How many of the team have it now, and where they are in it. */
  people: z.object({ all: z.int(), done: z.int(), underWay: z.int() }),
  person: drawnPersonSchema.nullable(),
  picture: lessonIconSchema.nullable(),
  title: z.string().nullable(),
  trainingId: uuidSchema().nullable(),
  whoeverJoins: z.boolean(),
});

type Given = { id: string; trainingId: string | null };
type Count = z.output<typeof givenSchema>["people"];

/** A course is counted as Required and its own page count it, over this team alone. */
async function countTheirs(
  db: PeopleDb,
  { assignments, groupId, today }: { assignments: readonly Given[]; groupId: string; today: Date },
): Promise<(given: Given) => Count> {
  const [coverageOf, works] = await Promise.all([
    readCoverage(db, {
      today,
      trainingIds: assignments.flatMap(({ trainingId }) => trainingId ?? []),
    }),
    db.query.teamsWorks.findMany({
      columns: { assignmentId: true, doneOn: true, personId: true, startedOn: true },
      where: {
        assignmentId: { in: assignments.flatMap(({ id, trainingId }) => (trainingId ? [] : id)) },
        person: { ...WORKS_THERE, groups: { groupId } },
      },
    }),
  ]);

  const worksOf = Map.groupBy(works, ({ assignmentId }) => assignmentId);

  const isHere = ({ groupIds }: { groupIds: string[] }) => groupIds.includes(groupId);

  const countOf = ({ id, trainingId }: Given): Count => {
    if (!trainingId) {
      const { done, people, started } = countStates(worksOf.get(id) ?? []);
      return { all: people, done, underWay: started };
    }

    const { covered, missing } = coverageOf(trainingId);
    const has = covered.filter((person) => person.isCounted && isHere(person));
    const open = missing.filter((person) => !person.excused && isHere(person));

    return {
      all: has.length + open.length,
      done: has.length,
      underWay: open.filter(({ hasStarted }) => hasStarted).length,
    };
  };

  return countOf;
}

export const seeGroup = defineTeamsRead({
  input: z.strictObject({
    groupId: uuidSchema(),
    shown: z.int().min(1).max(MOST_FACES).default(FACES),
  }),
  name: "seeGroup",
  needs: "leads",
  output: z.object({
    /** Whoever leads it comes first. */
    faces: z.array(faceSchema),
    given: z.array(givenSchema),
    id: uuidSchema(),
    name: z.string(),
    paths: z.array(z.object({ id: uuidSchema(), title: z.string() })),
    people: z.int(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }, { groupId, shown }) => {
    const [group, people, assignments, paths, { today }] = await Promise.all([
      db.query.teamsGroups.findFirst({
        where: { id: groupId },
        with: { people: { ...LEADS_FIRST, limit: shown } },
      }),
      db.$count(
        tables.teamsGroupPeople,
        matching.teamsGroupPeople({ groupId, person: WORKS_THERE }),
      ),
      db.query.teamsAssignments.findMany({
        orderBy: (row) => [
          asc(row.dueInDays),
          asc(row.dueInMonths),
          asc(row.createdAt),
          asc(row.id),
        ],
        where: {
          OR: [{ forEveryone: true }, { targets: { groupId } }],
          kind: { ne: "news" },
          pathId: { isNull: true },
          stoppedAt: { isNull: true },
        },
        with: {
          situation: { columns: { ...PICTURED_SITUATION, page: true, title: true } },
          training: { columns: { ...PICTURED_TRAINING, title: true } },
        },
      }),
      db.query.teamsPaths.findMany({
        columns: { id: true, title: true },
        orderBy: (row) => [asc(row.title), asc(row.id)],
        where: {
          assignments: {
            OR: [{ forEveryone: true }, { targets: { groupId } }],
            stoppedAt: { isNull: true },
            whoeverJoins: true,
          },
        },
      }),
      readToday(db, now),
    ]);

    if (!group) {
      return notThere();
    }

    const [countOf, lookOf, pictureOf] = await Promise.all([
      countTheirs(db, { assignments, groupId, today }),
      db.findLooks(group.people.map(({ personId }) => personId)),
      readPictures(assignments.flatMap(({ situation, training }) => [training, situation])),
    ]);

    return {
      faces: group.people.map(({ leads, person }) => ({
        ...person,
        leads,
        look: lookOf(person.id),
      })),
      given: assignments.map(({ situation, training, words, ...assignment }) => ({
        ...assignment,
        isRequired: Boolean(training?.cardId),
        people: countOf(assignment),
        person: readDrawnPerson(situation),
        picture: pictureOf(training, situation),
        title: training?.title ?? situation?.title ?? words,
      })),
      id: group.id,
      name: group.name,
      paths,
      people,
      today,
    };
  },
  tool: false,
});

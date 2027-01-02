import { type TeamsProof, asc, desc, db as everyCompany } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import "server-only";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { isInAMonth, isOnMonthAlone } from "../path/_utils/in-a-month";
import { byName } from "../people/_utils/by-name";
import { WORKS_THERE } from "../people/_utils/find-by-name";
import { findStillHere } from "../people/_utils/find-to-change";
import { isAwayOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { personLookSchema, shownPersonSchema } from "../people/person-look-contract";
import { drawnPersonSchema, readDrawnPerson } from "../pictures/drawn-person";
import { PICTURED_SITUATION, PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { getProofFile } from "../proof/_utils/proof-file";
import { findWhatWaits } from "../work/give-missing";
import { toState, workStateSchema } from "./_utils/work-state";

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

const KINDS = ["language", "meeting", "news", "situation", "task", "training"] as const;

const workSchema = z.object({
  assignmentId: uuidSchema(),
  by: z.enum(["everyone", "firstMonth", "name", "team"]),
  /** False for what a first month gives a whole team: it's taken out of the month. */
  canTakeBack: z.boolean(),
  doneOn: z.date().nullable(),
  dueOn: z.date().nullable(),
  id: uuidSchema(),
  isRequired: z.boolean(),
  kind: z.enum(KINDS),
  language: z.string().nullable(),
  passed: z.enum(["notYet", "passed"]).nullable(),
  person: drawnPersonSchema.nullable(),
  picture: lessonIconSchema.nullable(),
  situationId: uuidSchema().nullable(),
  state: workStateSchema,
  title: z.string().nullable(),
});

const waitSchema = workSchema.pick({
  id: true,
  isRequired: true,
  kind: true,
  language: true,
  person: true,
  picture: true,
  title: true,
});

type Given = {
  assignment: { forEveryone: boolean; pathId: string | null; targets: readonly unknown[] };
  round: number;
};

function toBy(work: Given): z.output<typeof workSchema>["by"] {
  if (isInAMonth(work)) {
    return "firstMonth";
  }

  if (work.assignment.forEveryone) {
    return "everyone";
  }

  return work.assignment.targets.length > 0 ? "name" : "team";
}

/** What somebody who isn't in yet gets that day, in the order it's for: their first day is ahead, or the plan is. */
async function readWaits(
  client: PeopleDb,
  {
    now,
    organizationId,
    person,
    today,
  }: {
    now: Date;
    organizationId: string;
    person: { firstDay: Date | null; id: string; stays: readonly unknown[] };
    today: Date;
  },
): Promise<z.output<typeof waitSchema>[]> {
  const isIn = person.stays.length > 0 && !(person.firstDay && person.firstDay > today);

  if (isIn) {
    return [];
  }

  const waits = await findWhatWaits(everyCompany, { now, organizationId, personIds: [person.id] });

  const assignments = await client.query.teamsAssignments.findMany({
    columns: { id: true, language: true, words: true },
    where: { id: { in: waits.map(({ assignmentId }) => assignmentId) } },
    with: {
      situation: { columns: { ...PICTURED_SITUATION, page: true, title: true } },
      training: { columns: { ...PICTURED_TRAINING, title: true } },
    },
  });

  const pictureOf = await readPictures(
    assignments.flatMap(({ situation, training }) => [training, situation]),
  );

  const byId = new Map(assignments.map((assignment) => [assignment.id, assignment]));

  return waits.flatMap(({ assignmentId, kind }) => {
    const given = byId.get(assignmentId);

    return given
      ? [
          {
            id: assignmentId,
            isRequired: Boolean(given.training?.cardId),
            kind,
            language: given.language,
            person: readDrawnPerson(given.situation),
            picture: pictureOf(given.training, given.situation),
            title: given.training?.title ?? given.situation?.title ?? given.words,
          },
        ]
      : [];
  });
}

/** We vouch for no other, so it has no page of its own. */
const OWN_CODES: ReadonlySet<string> = new Set([
  "here",
  "inPerson",
] satisfies TeamsProof["source"][]);

/** What they were given and the day they finished each. How it went is theirs. */
export const seePerson = defineTeamsRead({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seePerson",
  needs: "leads",
  output: z.object({
    awayUntil: z.date().nullable(),
    certificates: z.array(
      z.object({
        code: z.string().nullable(),
        hasFile: z.boolean(),
        id: uuidSchema(),
        /** The company wrote it down from a list of its own. */
        isFromBefore: z.boolean(),
        title: z.string(),
        validUntil: z.date().nullable(),
      }),
    ),
    /** Only while it's ahead. */
    firstDay: z.date().nullable(),
    groups: z.array(
      namedSchema.extend({
        /** Whoever else leads it, besides them and whoever reads. */
        leads: z.array(shownPersonSchema),
      }),
    ),
    hasMonth: z.boolean(),
    id: uuidSchema(),
    isAway: z.boolean(),
    look: personLookSchema,
    name: z.string(),
    shown: z.array(
      z.object({
        id: uuidSchema(),
        person: drawnPersonSchema.nullable(),
        situationId: uuidSchema().nullable(),
        title: z.string().nullable(),
      }),
    ),
    today: z.date(),
    /** What they get the day they're in. */
    waits: z.array(waitSchema),
    works: z.array(workSchema),
  }),
  reach: "people",
  run: async ({ actor, db: client, now }, { personId }) => {
    const listed = await client.query.teamsPeople.findMany({
      columns: { id: true, userId: true },
      where: { id: personId, leftOn: { isNull: true } },
    });

    const earlier = await client.findEarlier(listed);

    const [person, leads, works, shown, proofs, { today }] = await Promise.all([
      client.query.teamsPeople.findFirst({
        where: { id: personId, leftOn: { isNull: true } },
        with: {
          groups: { with: { group: { columns: { id: true, name: true } } } },
          stays: { columns: { id: true }, limit: 1, where: { toDay: { isNull: true } } },
        },
      }),
      client.query.teamsGroupPeople.findMany({
        columns: { groupId: true },
        where: {
          group: { people: { personId } },
          leads: true,
          person: WORKS_THERE,
          personId: { notIn: [actor.personId, personId] },
        },
        with: { person: { columns: { id: true, name: true } } },
      }),
      client.query.teamsWorks.findMany({
        orderBy: (row) => [desc(row.doneOn), asc(row.dueOn), asc(row.id)],
        where: { personId },
        with: {
          assignment: {
            columns: { forEveryone: true, language: true, pathId: true, words: true },
            with: { targets: { where: { personId } } },
          },
          situation: { columns: { ...PICTURED_SITUATION, page: true, title: true } },
          training: { columns: { ...PICTURED_TRAINING, title: true } },
        },
      }),
      client.query.teamsShownPractices.findMany({
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { personId, until: { gt: now } },
        with: { situation: { columns: { ...PICTURED_SITUATION, page: true, title: true } } },
      }),
      client.query.teamsProofs.findMany({
        orderBy: { doneOn: "desc" },
        where: {
          OR: [
            { personId, source: { in: ["beforeZoonk", "elsewhere", "inPerson"] } },
            { personId: { in: [...earlier.keys()] } },
          ],
          correctedBy: false,
        },
      }),
      readToday(client, now),
    ]);

    if (!person) {
      return notThere();
    }

    const { organizationId } = actor;

    const [waits, lookOf] = await Promise.all([
      readWaits(client, { now, organizationId, person, today }),
      client.findLooks([personId, ...leads.map(({ person: lead }) => lead.id)]),
    ]);

    const pictureOf = await readPictures(
      works.flatMap(({ situation, training }) => [training, situation]),
    );

    // One that ended is still what somebody typed from an old list, so it says until when it was good.
    const kept = proofs.filter(
      ({ source, validUntil }) => source === "beforeZoonk" || !validUntil || validUntil >= today,
    );

    return {
      awayUntil: person.awayUntil,
      certificates: kept.map((proof) => ({
        code: OWN_CODES.has(proof.source) ? proof.code : null,
        hasFile: getProofFile(proof) !== null,
        id: proof.id,
        isFromBefore: proof.source === "beforeZoonk",
        title: proof.title,
        validUntil: proof.validUntil,
      })),
      firstDay: person.firstDay && person.firstDay > today ? person.firstDay : null,
      groups: person.groups
        .map(({ group }) => ({
          ...group,
          leads: leads
            .filter(({ groupId }) => groupId === group.id)
            .map(({ person: lead }) => ({ ...lead, look: lookOf(lead.id) }))
            .toSorted(byName),
        }))
        .toSorted(byName),
      hasMonth: works.some((work) => isInAMonth(work)),
      id: person.id,
      isAway: isAwayOn(today, person),
      look: lookOf(personId),
      name: person.name,
      shown: shown.map(({ id, situation, situationId }) => ({
        id,
        person: readDrawnPerson(situation),
        situationId,
        title: situation?.title ?? null,
      })),
      today,
      // One they have already is among their works.
      waits: waits.filter(({ id }) => !works.some(({ assignmentId }) => assignmentId === id)),
      works: works
        .filter((work) => !isOnMonthAlone(work))
        .map(({ assignment, id, kind, result, situation, training, ...work }) => ({
          assignmentId: work.assignmentId,
          by: toBy({ assignment, round: work.round }),
          canTakeBack: assignment.pathId === null || assignment.targets.length > 0,
          doneOn: work.doneOn,
          dueOn: work.dueOn,
          id,
          isRequired: Boolean(training?.cardId),
          kind,
          language: assignment.language,
          passed: result,
          person: readDrawnPerson(situation),
          picture: pictureOf(training, situation),
          situationId: work.situationId,
          state: toState([work]),
          title: training?.title ?? situation?.title ?? assignment.words,
        })),
    };
  },
  tool: false,
});

/** A read can't say somebody's page was opened, since pages are fetched before anybody taps. */
export const openPerson = defineTeamsChange({
  input: z.strictObject({ personId: uuidSchema() }),
  name: "openPerson",
  needs: "leads",
  output: z.object({ personId: uuidSchema() }),
  reach: "people",
  run: async ({ db }, { personId }) => {
    await findStillHere(db, personId);
    return { aboutId: personId, after: null, before: null, output: { personId } };
  },
  tool: false,
});

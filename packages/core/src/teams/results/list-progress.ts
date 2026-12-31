import { type Filter, type TeamsWork, desc } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { notThere } from "../access/teams-answer";
import { BY_NAME, whoIsAfter } from "../people/_utils/after-person";
import { findPeopleByName } from "../people/_utils/find-by-name";
import { readToday } from "../people/_utils/read-today";
import { personLookSchema } from "../people/person-look-contract";
import { readCoverage } from "../required/_utils/coverage";
import { signatureSchema } from "../work/work-facts";
import { pickShown, readProvenOn } from "./_utils/describe-people";
import { findNews, findTraining } from "./_utils/find-training";
import { type WorkState, toState, workStateSchema } from "./_utils/work-state";

const PAGE_SIZE = 50;
const MAX_SEARCH = 100;

const signedSchema = z.object({ on: z.date(), version: z.date() });

/** Of the company's own words, whichever language they signed them in. */
function toOwnHash(signed: ReturnType<typeof signedOf>): string[] {
  return signed ? [signed.of ?? signed.textHash] : [];
}

function signedOf(works: readonly Pick<TeamsWork, "signature">[]) {
  const signed = works.map(({ signature }) => signatureSchema.safeParse(signature).data?.policy);
  return signed.find((policy) => policy !== undefined);
}

/** Where everybody is who's asked for a course, as Required counts them. */
async function readStates(
  client: PeopleDb,
  { today, trainingId }: { today: Date; trainingId: string },
): Promise<ReadonlyMap<string, WorkState>> {
  const coverage = await readCoverage(client, { today, trainingIds: [trainingId] });
  const { coveredIds, missing } = coverage(trainingId);

  return new Map<string, WorkState>([
    ...coveredIds.map((id) => [id, "done"] as const),
    ...missing
      .filter(({ excused }) => !excused)
      .map(({ hasStarted, id }) => [id, hasStarted ? "started" : "notYet"] as const),
  ]);
}

/** Null is whoever is in no team, and left out is everybody. */
function inTeam(groupId: string | null | undefined): Filter<"teamsPeople"> {
  if (groupId === undefined) {
    return {};
  }

  return groupId === null ? { NOT: { groups: true } } : { groups: { groupId } };
}

export const listProgress = defineTeamsRead({
  input: z.strictObject({
    about: z.enum(["course", "news"]).default("course"),
    after: uuidSchema().optional(),
    /** One team's people. Null: whoever is in none. */
    groupId: uuidSchema().nullable().optional(),
    search: z.string().trim().max(MAX_SEARCH).optional(),
    state: workStateSchema.optional(),
    trainingId: uuidSchema(),
  }),
  name: "listProgress",
  needs: "leads",
  output: z.object({
    next: uuidSchema().nullable(),
    people: z.array(
      z.object({
        doneOn: z.date().nullable(),
        dueOn: z.date().nullable(),
        id: uuidSchema(),
        look: personLookSchema,
        name: z.string(),
        passed: z.enum(["notYet", "passed"]).nullable(),
        signed: signedSchema.nullable(),
        state: workStateSchema,
      }),
    ),
    title: z.string(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db: client, now }, { about, after, groupId, search, state, trainingId }) => {
    const [training, { timeZone, today }, news] = await Promise.all([
      findTraining(client, trainingId),
      readToday(client, now),
      about === "news" ? findNews(client, trainingId) : null,
    ]);

    if (about === "news" && !news) {
      return notThere();
    }

    const given = news ? { assignmentId: news.id } : { kind: "training" as const, trainingId };

    const stateOf = news ? null : await readStates(client, { today, trainingId });

    const isOpen = { ...given, doneOn: { isNull: true as const } };

    const ofNews: Record<WorkState, Filter<"teamsPeople">> = {
      done: { NOT: { works: isOpen }, works: { ...given, doneOn: { isNotNull: true } } },
      notYet: { works: { ...isOpen, startedOn: { isNull: true } } },
      started: { works: { ...isOpen, startedOn: { isNotNull: true } } },
    };

    const ids = [...(stateOf ?? [])].flatMap(([id, one]) =>
      state === undefined || one === state ? [id] : [],
    );

    const newsWhere = state ? ofNews[state] : { works: given };

    const [next, named] = await Promise.all([
      whoIsAfter(client, after),
      search ? findPeopleByName(client, search) : null,
    ]);

    const found = await client.query.teamsPeople.findMany({
      limit: PAGE_SIZE + 1,
      orderBy: BY_NAME,
      where: {
        AND: [
          stateOf ? { id: { in: ids } } : newsWhere,
          next,
          named ? { id: { in: named.map(({ id }) => id) } } : {},
          inTeam(groupId),
        ],
        leftOn: { isNull: true },
      },
      with: { works: { orderBy: (row) => [desc(row.round), desc(row.createdAt)], where: given } },
    });

    const people = found.slice(0, PAGE_SIZE);

    const [provenOn, lookOf] = await Promise.all([
      readProvenOn(client, { personIds: people.map(({ id }) => id), trainingId }),
      client.findLooks(people.map(({ id }) => id)),
    ]);

    const hashes = people.flatMap(({ works }) => toOwnHash(signedOf(works)));

    const texts = await client.query.teamsTexts.findMany({
      columns: { createdAt: true, hash: true },
      where: { hash: { in: [...hashes] } },
    });

    const savedOn = new Map(
      texts.map(({ createdAt, hash }) => [hash, getDateInTimeZone({ date: createdAt, timeZone })]),
    );

    return {
      next: found.length > PAGE_SIZE ? (people.at(-1)?.id ?? null) : null,
      people: people.map(({ id, name, works }) => {
        const isDone = (stateOf?.get(id) ?? toState(works)) === "done";
        const shown = pickShown(works, { isDone });
        const signed = signedOf(works);
        const version = signed && savedOn.get(signed.of ?? signed.textHash);

        return {
          doneOn: shown?.doneOn ?? (isDone && !news ? (provenOn.get(id) ?? null) : null),
          dueOn: shown?.dueOn ?? null,
          id,
          look: lookOf(id),
          name,
          passed: shown?.result ?? null,
          signed: signed && version ? { on: new Date(signed.on), version } : null,
          state: stateOf?.get(id) ?? toState(works),
        };
      }),
      title: training.title,
      today,
    };
  },
  tool: false,
});

import "server-only";
import {
  type Filter,
  type TeamsLink,
  db,
  desc,
  foundRow,
  keepDatabaseWarm,
  tables,
} from "@zoonk/db";
import { dropNullCharacters } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { io } from "next/cache";
import { z } from "zod";
import { type PeopleDb, companyDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { notThere } from "../access/teams-answer";
import { makeLink, openLink, stopLink } from "../joining/_utils/links";
import { digestToken } from "../joining/tokens";
import { type InspectorFile, inspectorFileSchema, readFile, shownSchema } from "./_utils/read-file";

export type { ProofRecord } from "./_utils/proof-record";
export type { InspectorFile } from "./_utils/read-file";

const MAX_DAYS = 30;
const MAX_NAME = 120;
const OPENED = "openInspectorLink";

/** While whoever made it still runs the company too. */
const openInspection = (now: Date) =>
  ({
    ...openLink(now),
    kind: "inspect",
    madeBy: { leftOn: { isNull: true }, role: { in: ["runs", "owns"] } },
  }) satisfies Filter<"teamsLinks">;

export const readInspectorFile = defineTeamsRead({
  input: z.strictObject({ shown: shownSchema.prefault({}) }),
  name: "readInspectorFile",
  needs: "runs",
  output: inspectorFileSchema,
  reach: "people",
  run: ({ actor, db: client, now }, { shown }) =>
    readFile(client, { now, organizationId: actor.organizationId, shown }),
  tool: false,
});

/** The link shows that file, and nothing else of the company, until a day. */
export const makeInspectorLink = defineTeamsChange({
  input: z.strictObject({ days: z.int().min(1).max(MAX_DAYS), shown: shownSchema.prefault({}) }),
  name: "makeInspectorLink",
  needs: "runs",
  output: z.object({ endsAt: z.date(), id: uuidSchema(), path: z.string() }),
  reach: "company",
  run: async ({ actor, db: client, now }, { days, shown }) => {
    const known = await client.$count(
      tables.teamsTrainings,
      matching.teamsTrainings({ id: { in: [...shown.trainingIds] } }),
    );

    const team =
      shown.groupId &&
      (await client.$count(tables.teamsGroups, matching.teamsGroups({ id: shown.groupId })));

    if (known < new Set(shown.trainingIds).size || team === 0) {
      return notThere();
    }

    const { endsAt, id, token } = await makeLink(client, {
      days,
      kind: "inspect",
      madeById: actor.personId,
      now,
      shows: shown,
    });

    return {
      aboutId: id,
      after: { days, from: shown.from, to: shown.to, trainings: shown.trainingIds.length },
      before: null,
      output: { endsAt, id, path: `/inspect/${token}` },
    };
  },
  tool: false,
});

const visitSchema = z.object({ at: z.date(), name: z.string() });

const linkSchema = z.object({
  endsAt: z.date(),
  id: uuidSchema(),
  isOpen: z.boolean(),
  openedBy: z.array(visitSchema),
  /** What its file holds, by name. Null: every training, every team, every year. */
  shows: z.object({
    from: inspectorFileSchema.shape.from,
    team: z.string().nullable(),
    training: z.string().nullable(),
  }),
});

/** The names of what each link shows, as they are now. */
async function readShows(client: PeopleDb, links: readonly Pick<TeamsLink, "id" | "shows">[]) {
  const shown = links.map(({ id, shows }) => [id, shownSchema.parse(shows ?? {})] as const);

  const [trainings, groups] = await Promise.all([
    client.query.teamsTrainings.findMany({
      columns: { id: true, title: true },
      where: { id: { in: shown.flatMap(([, { trainingIds }]) => trainingIds) } },
    }),
    client.query.teamsGroups.findMany({
      columns: { id: true, name: true },
      where: { id: { in: shown.flatMap(([, { groupId }]) => groupId ?? []) } },
    }),
  ]);

  const titleOf = new Map(trainings.map(({ id, title }) => [id, title]));
  const nameOf = new Map(groups.map(({ id, name }) => [id, name]));

  return new Map(
    shown.map(([id, { from, groupId, looseTitle, trainingIds }]) => [
      id,
      {
        from,
        team: nameOf.get(groupId ?? "") ?? null,
        training:
          looseTitle ?? (trainingIds.flatMap((one) => titleOf.get(one) ?? []).join(", ") || null),
      },
    ]),
  );
}

export const listInspectorLinks = defineTeamsRead({
  input: z.strictObject({}),
  name: "listInspectorLinks",
  needs: "runs",
  output: z.array(linkSchema),
  reach: "people",
  run: async ({ db: client, now }) => {
    const [links, open] = await Promise.all([
      client.query.teamsLinks.findMany({
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { kind: "inspect" },
      }),
      client.query.teamsLinks.findMany({ columns: { id: true }, where: openInspection(now) }),
    ]);

    const isOpen = new Set(open.map(({ id }) => id));

    const [opened, showsOf] = await Promise.all([
      client.query.teamsHistories.findMany({
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { aboutId: { in: links.map(({ id }) => id) }, what: OPENED },
      }),
      readShows(client, links),
    ]);

    return links.map(({ endsAt, id }) => ({
      endsAt,
      id,
      isOpen: isOpen.has(id),
      openedBy: opened
        .filter(({ aboutId }) => aboutId === id)
        .map(({ createdAt, personName }) => ({ at: createdAt, name: personName ?? "" })),
      shows: showsOf.get(id) ?? { from: null, team: null, training: null },
    }));
  },
  tool: false,
});

export const stopInspectorLink = defineTeamsChange({
  input: z.strictObject({ linkId: uuidSchema() }),
  name: "stopInspectorLink",
  needs: "runs",
  output: z.object({ id: uuidSchema() }),
  reach: "company",
  run: ({ db: client, now }, { linkId }) => stopLink(client, { kind: "inspect", linkId, now }),
  tool: false,
});

async function findOpenLink(token: string, now: Date) {
  const link = await everyCompanyDb(db).query.teamsLinks.findFirst({
    where: { ...openInspection(now), digest: digestToken(token) },
    with: { madeBy: { columns: { id: true } } },
  });

  return link?.madeBy ? { ...link, makerId: link.madeBy.id } : null;
}

export async function readInspectorLink(token: string): Promise<{ company: string } | null> {
  await io();
  const link = await findOpenLink(token, new Date());

  const company =
    link &&
    (await db.query.organizations.findFirst({
      columns: { name: true },
      where: { id: link.organizationId },
    }));

  return company ? { company: company.name } : null;
}

const visitorSchema = z.string().trim().min(1).max(MAX_NAME);

/**
 * The company reads who they say they are. Each person who opens a forwarded link is asked. Null for a link
 * that ended, or for no name.
 */
export async function openInspectorLink({
  name,
  token,
}: {
  name: string;
  token: string;
}): Promise<{ visitId: string } | null> {
  const visitor = visitorSchema.safeParse(dropNullCharacters(name));
  const link = visitor.success ? await findOpenLink(token, new Date()) : null;

  if (!visitor.success || !link) {
    return null;
  }

  const visit = foundRow(
    await systemDb(db, link.organizationId)
      .insert(tables.teamsHistories)
      .values({ aboutId: link.id, by: "person", personName: visitor.data, what: OPENED })
      .returning(),
  );

  return { visitId: visit.id };
}

/** For whoever said who they are. It's read again each time, so it ends when the link does. */
export async function readInspectorVisit({
  token,
  visitId,
}: {
  token: string;
  visitId: string;
}): Promise<(InspectorFile & { endsAt: Date }) | null> {
  await io();
  const now = new Date();
  const link = uuidSchema().safeParse(visitId).success ? await findOpenLink(token, now) : null;

  if (!link) {
    return null;
  }

  const { endsAt, id, makerId, organizationId, shows } = link;

  const visit = await systemDb(db, organizationId).query.teamsHistories.findFirst({
    where: { aboutId: id, id: visitId, what: OPENED },
  });

  if (!visit) {
    return null;
  }

  // They go from page to page.
  keepDatabaseWarm();
  const client = companyDb(db, { organizationId, personId: makerId, reach: { kind: "everyone" } });

  const file = await readFile(client, {
    now,
    organizationId,
    shown: shownSchema.parse(shows ?? {}),
  });

  return { ...inspectorFileSchema.parse(file), endsAt };
}

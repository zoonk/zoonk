import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { io } from "next/cache";
import { z } from "zod";
import { companyDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { notThere, refuse } from "../access/teams-answer";
import { digestToken, newToken } from "../joining/tokens";
import { type InspectorFile, inspectorFileSchema, readFile, shownSchema } from "./_utils/read-file";

export type { ProofRecord } from "./_utils/proof-record";
export type { InspectorFile } from "./_utils/read-file";

const MAX_DAYS = 30;
const MAX_NAME = 120;
const OPENED = "openInspectorLink";

/** What whoever runs it can hand over: who's missing first, then each record and the words of each course. */
export const readInspectorFile = defineTeamsRead({
  input: z.strictObject({ shown: shownSchema.prefault({}) }),
  name: "readInspectorFile",
  needs: "runs",
  output: inspectorFileSchema,
  reach: "people",
  run: ({ actor, db, now }, { shown }) =>
    readFile(db, { now, organizationId: actor.organizationId, shown }),
  tool: false,
});

/** A link that shows that file, and nothing else of the company, until a day. Its code is told once, here. */
export const makeInspectorLink = defineTeamsChange({
  input: z.strictObject({ days: z.int().min(1).max(MAX_DAYS), shown: shownSchema.prefault({}) }),
  name: "makeInspectorLink",
  needs: "runs",
  output: z.object({ endsAt: z.date(), id: uuidSchema(), path: z.string() }),
  reach: "company",
  run: async ({ actor, db, now }, { days, shown }) => {
    const known = await db.teamsTraining.count({ where: { id: { in: shown.trainingIds } } });

    if (known < new Set(shown.trainingIds).size) {
      return notThere();
    }

    const token = newToken();

    const link = await db.teamsLink.create({
      data: {
        digest: digestToken(token),
        endsAt: new Date(now.getTime() + days * MS_PER_DAY),
        kind: "inspect",
        madeById: actor.personId,
        shows: shown,
      },
    });

    return {
      aboutId: link.id,
      after: { days, from: shown.from, to: shown.to, trainings: shown.trainingIds.length },
      before: null,
      output: { endsAt: link.endsAt, id: link.id, path: `/inspect/${token}` },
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
});

/** The links made, and who opened each one, by the name they gave. */
export const listInspectorLinks = defineTeamsRead({
  input: z.strictObject({}),
  name: "listInspectorLinks",
  needs: "runs",
  output: z.array(linkSchema),
  reach: "people",
  run: async ({ db, now }) => {
    const links = await db.teamsLink.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      where: { kind: "inspect" },
    });

    const opened = await db.teamsHistory.findMany({
      orderBy: { createdAt: "desc" },
      where: { aboutId: { in: links.map(({ id }) => id) }, what: OPENED },
    });

    return links.map(({ endsAt, id, stoppedAt }) => ({
      endsAt,
      id,
      isOpen: !stoppedAt && endsAt > now,
      openedBy: opened
        .filter(({ aboutId }) => aboutId === id)
        .map(({ createdAt, personName }) => ({ at: createdAt, name: personName ?? "" })),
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
  run: async ({ db, now }, { linkId }) => {
    const { count } = await db.teamsLink.updateMany({
      data: { stoppedAt: now },
      where: { id: linkId, kind: "inspect", stoppedAt: null },
    });

    return count === 0
      ? refuse("stopped")
      : { aboutId: linkId, after: null, before: null, output: { id: linkId } };
  },
  tool: false,
});

/** A link works until its day, while nobody stopped it and whoever made it still runs the company. */
async function findOpenLink(token: string, now: Date) {
  const link = await everyCompanyDb(prisma).teamsLink.findFirst({
    include: { madeBy: { select: { id: true, leftOn: true, role: true } } },
    where: { digest: digestToken(token), endsAt: { gt: now }, kind: "inspect", stoppedAt: null },
  });

  const maker = link?.madeBy;
  const isTheirs = maker && !maker.leftOn && (maker.role === "runs" || maker.role === "owns");
  return link && isTheirs ? { ...link, makerId: maker.id } : null;
}

/** Whose proof a link opens, before anybody says who they are. Null for one that ended or never was. */
export async function readInspectorLink(token: string): Promise<{ company: string } | null> {
  await io();
  const link = await findOpenLink(token, new Date());

  const company =
    link &&
    (await prisma.organization.findUnique({
      select: { name: true },
      where: { id: link.organizationId },
    }));

  return company ? { company: company.name } : null;
}

const visitorSchema = z.string().trim().min(1).max(MAX_NAME);

/**
 * Somebody with the link says who they are, which the company reads, and gets a key to the file. Each person who
 * opens a forwarded link is asked. Null for a link that ended, or for no name.
 */
export async function openInspectorLink({
  name,
  token,
}: {
  name: string;
  token: string;
}): Promise<{ visitId: string } | null> {
  const visitor = visitorSchema.safeParse(name);
  const link = visitor.success ? await findOpenLink(token, new Date()) : null;

  if (!visitor.success || !link) {
    return null;
  }

  const visit = await systemDb(prisma, link.organizationId).teamsHistory.create({
    data: { aboutId: link.id, by: "person", personName: visitor.data, what: OPENED },
  });

  return { visitId: visit.id };
}

/** The file behind a link, for whoever said who they are. It's read again each time, so it ends when the link does. */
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

  const visit = await systemDb(prisma, organizationId).teamsHistory.findFirst({
    where: { aboutId: id, id: visitId, what: OPENED },
  });

  if (!visit) {
    return null;
  }

  const db = companyDb(prisma, { organizationId, personId: makerId, reach: { kind: "everyone" } });

  const file = await readFile(db, { now, organizationId, shown: shownSchema.parse(shows ?? {}) });
  return { ...inspectorFileSchema.parse(file), endsAt };
}

import "server-only";
import { type TransactionClient, db, desc, eq, tables } from "@zoonk/db";
import { TeamsProposalState } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { type LessonIcon, lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { countInTeams } from "../ai/count-teams";
import { givenBySchema } from "../giving/_utils/give-contract";
import { readRule } from "../giving/_utils/law-giving";
import { sortRows } from "../path/path-parts";
import { describeRows, describedThingSchema } from "../path/see-paths";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { readPictures } from "../pictures/read-pictures";
import { closeProposal } from "./close-proposal";
import {
  type Proposal,
  digestProposal,
  findProposal,
  findProposalProblem,
  readProposals,
} from "./find-proposal";
import { pictureWordsSchema, readPictureWords } from "./picture-words";
import {
  type ProposedTo,
  listParts,
  payloadSchema,
  reachesPeople,
  toProposalKind,
} from "./proposal-contract";

const MAX_LISTED = 100;
const MAX_WHY = 1000;

const partSchema = z.object({
  fixId: uuidSchema().nullable(),
  id: uuidSchema(),
  isOpened: z.boolean(),
  isUnwritten: z.boolean(),
  /** Words on its picture that change. */
  onPicture: pictureWordsSchema,
  place: z.int().nullable(),
  title: z.string().nullable(),
});

const toSchema = z.object({
  groups: z.array(z.object({ id: uuidSchema(), name: z.string() })).nullable(),
  people: z.int(),
});

const givingSchema = toSchema.extend({
  by: givenBySchema,
  everyMonths: z.int().nullable(),
  /** Of a course or a practice that's there already. */
  picture: lessonIconSchema.nullable(),
  thing: z.string().nullable(),
  whoeverJoins: z.boolean(),
});

async function findToolNames(
  client: TransactionClient,
  clientIds: readonly string[],
): Promise<Map<string, string | null>> {
  const asked = [...new Set(clientIds)].filter((id) => id !== DASHBOARD_CLIENT);

  const clients =
    asked.length > 0
      ? await client.query.oauthClients.findMany({
          columns: { clientId: true, name: true },
          where: { clientId: { in: [...asked] } },
        })
      : [];

  return new Map(clients.map(({ clientId, name }) => [clientId, name]));
}

async function readTo(
  client: CompanyDb,
  { organizationId, to }: { organizationId: string; to: ProposedTo },
) {
  const [groups, people] = await Promise.all([
    to.kind === "teams"
      ? client.query.teamsGroups.findMany({
          columns: { id: true, name: true },
          where: { id: { in: [...to.groupIds] } },
        })
      : null,
    countInTeams(db, { groupIds: to.kind === "teams" ? to.groupIds : null, organizationId }),
  ]);

  return { groups: groups?.toSorted(byName) ?? null, people };
}

async function readPicture(
  client: CompanyDb,
  what: NonNullable<Proposal["payload"]["give"]>["what"],
): Promise<LessonIcon | null> {
  const found =
    (what.kind === "training" &&
      (await client.query.teamsTrainings.findFirst({ where: { id: what.trainingId } }))) ||
    (what.kind === "situation" &&
      (await client.query.teamsSituations.findFirst({ where: { id: what.situationId } }))) ||
    null;

  const pictureOf = await readPictures([found]);
  return pictureOf(found);
}

async function readTitle(
  client: CompanyDb,
  { id, kind }: { id: string; kind: "situation" | "training" },
): Promise<string | null> {
  const found =
    kind === "training"
      ? await client.query.teamsTrainings.findFirst({ where: { id } })
      : await client.query.teamsSituations.findFirst({ where: { id } });

  return found?.title ?? null;
}

export const seeProposal = defineTeamsRead({
  input: z.strictObject({ proposalId: uuidSchema() }),
  name: "seeProposal",
  needs: "writes",
  output: z.object({
    batchId: uuidSchema().nullable(),
    give: givingSchema.nullable(),
    id: uuidSchema(),
    isYours: z.boolean(),
    message: toSchema.extend({ thing: z.string().nullable(), words: z.string() }).nullable(),
    newCourse: z.boolean(),
    parts: z.array(partSchema),
    path: z.object({ rows: z.array(describedThingSchema), title: z.string() }).nullable(),
    problem: z.enum(["closed", "media", "unread"]).nullable(),
    reason: z.string(),
    reviewed: z.string(),
    situation: payloadSchema.shape.situation,
    state: z.enum(TeamsProposalState),
    today: z.date(),
    via: z.string().nullable(),
    why: z.string().nullable(),
  }),
  reach: "company",
  run: async ({ actor, db: client, now }, { proposalId }) => {
    const { organizationId, userId } = actor;
    const proposal = await findProposal(db, { id: proposalId, organizationId });

    if (!proposal) {
      return notThere();
    }

    const { batchId, clientId, openedIds, parts, payload, state, why } = proposal;
    const { give, message, path, reason, situation } = payload;
    const opened = new Set(openedIds);
    const names = await findToolNames(db, [clientId]);
    const onPicture = await readPictureWords(db, proposal);
    const { today } = await readToday(client, now);

    const readGiven = async () => {
      if (!give || give.what.kind === "newCourse") {
        return null;
      }

      const { what } = give;

      if (what.kind === "training") {
        return readTitle(client, { id: what.trainingId, kind: "training" });
      }

      if (what.kind === "situation") {
        return readTitle(client, { id: what.situationId, kind: "situation" });
      }

      return what.kind === "language" ? what.language : what.words;
    };

    return {
      batchId,
      give: give && {
        ...(await readTo(client, { organizationId, to: give.to })),
        by: give.by,
        everyMonths: (await readRule(client, give)).everyMonths,
        picture: await readPicture(client, give.what),
        thing: await readGiven(),
        whoeverJoins: give.whoeverJoins,
      },
      id: proposal.id,
      isYours: proposal.askedById === userId,
      message: message && {
        ...(await readTo(client, { organizationId, to: message.to })),
        thing: await readTitle(client, message.about),
        words: message.words,
      },
      newCourse: give?.what.kind === "newCourse",
      parts: parts.map((part) => ({
        ...part,
        isOpened: opened.has(part.id),
        onPicture: onPicture.get(part.id) ?? [],
      })),
      path: path && {
        rows: await describeRows(client, sortRows(path.things.map((thing) => ({ thing })))),
        title: path.title,
      },
      problem: findProposalProblem(proposal),
      reason,
      reviewed: digestProposal(proposal, { userId }),
      situation,
      state,
      today,
      via: names.get(clientId) ?? null,
      why,
    };
  },
  tool: false,
});

async function toListed(client: TransactionClient, proposals: readonly Proposal[]) {
  const names = await findToolNames(
    client,
    proposals.map(({ clientId }) => clientId),
  );

  return proposals.map(({ clientId, createdAt, fixes, id, parts, payload }) => {
    const courses = fixes.flatMap(({ changes }) =>
      changes.flatMap((change) =>
        change.op === "create" && change.model === "Course" ? [change.row.title] : [],
      ),
    );

    const titles = [...courses, ...parts.map(({ title }) => title)];

    return {
      at: createdAt,
      id,
      kind: courses.length > 0 ? ("course" as const) : toProposalKind(payload),
      parts: listParts(payload),
      title:
        titles.find((title) => title !== null) ?? payload.path?.title ?? (payload.reason || null),
      via: names.get(clientId) ?? null,
    };
  });
}

export async function readWaitingProposals(
  client: CompanyDb,
  { organizationId, take }: { organizationId: string; take: number },
) {
  const rows = await client.query.teamsProposals.findMany({
    limit: take,
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where: { state: "waiting" },
  });

  return toListed(db, await readProposals(db, { organizationId, rows }));
}

export const listProposals = defineTeamsRead({
  input: z.strictObject({}),
  name: "listProposals",
  needs: "writes",
  output: z.array(
    z.object({
      at: z.date(),
      id: uuidSchema(),
      parts: z.array(z.enum(["give", "message", "path", "situation"])),
      title: z.string().nullable(),
      via: z.string().nullable(),
    }),
  ),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client }) => {
    const rows = await client.query.teamsProposals.findMany({
      limit: MAX_LISTED,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { state: { in: ["approved", "waiting"] } },
    });

    const listed = await toListed(db, await readProposals(db, { organizationId, rows }));
    return listed.map(({ kind: _kind, ...proposal }) => proposal);
  },
  tool: false,
});

/** The page says so once the part is on screen, never a read. */
export const openProposalPart = defineTeamsChange({
  input: z.strictObject({ partId: uuidSchema(), proposalId: uuidSchema() }),
  name: "openProposalPart",
  needs: "writes",
  output: z.object({ left: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId }, db: client, tx }, { partId, proposalId }) => {
    const proposal = await findProposal(tx, { id: proposalId, organizationId });

    if (!proposal?.parts.some(({ id }) => id === partId)) {
      return notThere();
    }

    const opened = new Set([...proposal.openedIds, partId]);

    await client
      .update(tables.teamsProposals)
      .set({ openedIds: [...opened] })
      .where(eq(tables.teamsProposals.id, proposal.id));

    return {
      aboutId: proposal.id,
      after: null,
      before: null,
      output: { left: proposal.parts.filter(({ id }) => !opened.has(id)).length },
    };
  },
  tool: false,
});

/** Nothing changes, and their AI is told why. */
export const declineProposal = defineTeamsChange({
  input: z.strictObject({
    proposalId: uuidSchema(),
    why: z.string().trim().max(MAX_WHY).default(""),
  }),
  name: "declineProposal",
  needs: "writes",
  output: z.object({ state: z.enum(TeamsProposalState) }),
  reach: "company",
  run: async ({ actor, now, tx }, { proposalId, why }) => {
    const { organizationId, personId, userId } = actor;
    const proposal = await findProposal(tx, { id: proposalId, organizationId });

    if (!proposal) {
      return notThere();
    }

    const { decidedById, payload, state: before } = proposal;
    const isAnothers = before === "approved" && decidedById !== personId;

    if ((reachesPeople(payload) || isAnothers) && !holdsNeed(actor, "runs")) {
      return refuse("notYours");
    }

    const state = await closeProposal(tx, { now, personId, proposal, userId, why });

    return state
      ? {
          aboutId: proposal.id,
          after: { state, ...(why && { why }) },
          before: { reason: proposal.payload.reason },
          output: { state },
        }
      : refuse("decided");
  },
  tool: false,
});

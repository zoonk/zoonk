import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { TeamsProposalState } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { type CompanyDb } from "../access/company-db";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { holdsNeed } from "../access/teams-actor";
import { notThere, refuse } from "../access/teams-answer";
import { countInTeams } from "../ai/count-teams";
import { givenBySchema } from "../giving/_utils/give-contract";
import { sortRows } from "../path/path-parts";
import { describeRows, describedThingSchema } from "../path/see-paths";
import { byName } from "../people/_utils/by-name";
import { closeProposal } from "./close-proposal";
import {
  type Proposal,
  digestProposal,
  findProposal,
  findProposalProblem,
  readProposals,
} from "./find-proposal";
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
  place: z.int().nullable(),
  title: z.string().nullable(),
});

const toSchema = z.object({
  /** The teams it's for. Null: everybody. */
  groups: z.array(z.object({ id: uuidSchema(), name: z.string() })).nullable(),
  /** How many work in them today. */
  people: z.int(),
});

const givingSchema = toSchema.extend({
  by: givenBySchema,
  everyMonths: z.int().nullable(),
  /** What it is, in words: a course's title, a task, a language's code. */
  thing: z.string().nullable(),
  whoeverJoins: z.boolean(),
});

/** Who asked for each: the tool's name, by the id it connected with. */
async function findToolNames(
  db: TransactionClient,
  clientIds: readonly string[],
): Promise<Map<string, string | null>> {
  const asked = [...new Set(clientIds)].filter((id) => id !== DASHBOARD_CLIENT);

  const clients =
    asked.length > 0
      ? await db.oauthClient.findMany({
          select: { clientId: true, name: true },
          where: { clientId: { in: asked } },
        })
      : [];

  return new Map(clients.map(({ clientId, name }) => [clientId, name]));
}

async function readTo(
  db: CompanyDb,
  { organizationId, to }: { organizationId: string; to: ProposedTo },
) {
  const [groups, people] = await Promise.all([
    to.kind === "teams"
      ? db.teamsGroup.findMany({
          select: { id: true, name: true },
          where: { id: { in: to.groupIds } },
        })
      : null,
    countInTeams(prisma, { groupIds: to.kind === "teams" ? to.groupIds : null, organizationId }),
  ]);

  return { groups: groups?.toSorted(byName) ?? null, people };
}

async function readTitle(
  db: CompanyDb,
  { id, kind }: { id: string; kind: "situation" | "training" },
): Promise<string | null> {
  const found =
    kind === "training"
      ? await db.teamsTraining.findFirst({ where: { id } })
      : await db.teamsSituation.findFirst({ where: { id } });

  return found?.title ?? null;
}

/** One thing their AI asked for: what's in it, who'd get it, and what's left to open before a yes. */
export const seeProposal = defineTeamsRead({
  input: z.strictObject({ proposalId: uuidSchema() }),
  name: "seeProposal",
  needs: "writes",
  output: z.object({
    batchId: uuidSchema().nullable(),
    give: givingSchema.nullable(),
    id: uuidSchema(),
    /** They, or their AI, asked for it. */
    isYours: z.boolean(),
    message: toSchema.extend({ thing: z.string().nullable(), words: z.string() }).nullable(),
    newCourse: z.boolean(),
    parts: z.array(partSchema),
    /** A first month, in its order. */
    path: z.object({ rows: z.array(describedThingSchema), title: z.string() }).nullable(),
    problem: z.enum(["closed", "media", "unread"]).nullable(),
    reason: z.string(),
    /** Names exactly what this page shows. */
    reviewed: z.string(),
    situation: payloadSchema.shape.situation,
    state: z.enum(TeamsProposalState),
    /** The tool that asked, such as Claude. */
    via: z.string().nullable(),
    why: z.string().nullable(),
  }),
  reach: "company",
  run: async ({ actor, db }, { proposalId }) => {
    const { organizationId, userId } = actor;
    const proposal = await findProposal(prisma, { id: proposalId, organizationId });

    if (!proposal) {
      return notThere();
    }

    const { batchId, clientId, openedIds, parts, payload, state, why } = proposal;
    const { give, message, path, reason, situation } = payload;
    const opened = new Set(openedIds);
    const names = await findToolNames(prisma, [clientId]);

    const readGiven = async () => {
      if (!give || give.what.kind === "newCourse") {
        return null;
      }

      const { what } = give;

      if (what.kind === "training") {
        return readTitle(db, { id: what.trainingId, kind: "training" });
      }

      if (what.kind === "situation") {
        return readTitle(db, { id: what.situationId, kind: "situation" });
      }

      return what.kind === "language" ? what.language : what.words;
    };

    return {
      batchId,
      give: give && {
        ...(await readTo(db, { organizationId, to: give.to })),
        by: give.by,
        everyMonths: give.everyMonths,
        thing: await readGiven(),
        whoeverJoins: give.whoeverJoins,
      },
      id: proposal.id,
      isYours: proposal.askedById === userId,
      message: message && {
        ...(await readTo(db, { organizationId, to: message.to })),
        thing: await readTitle(db, message.about),
        words: message.words,
      },
      newCourse: give?.what.kind === "newCourse",
      parts: parts.map((part) => ({ ...part, isOpened: opened.has(part.id) })),
      path: path && {
        rows: await describeRows(db, sortRows(path.things.map((thing) => ({ thing })))),
        title: path.title,
      },
      problem: findProposalProblem(proposal),
      reason,
      reviewed: digestProposal(proposal, { userId }),
      situation,
      state,
      via: names.get(clientId) ?? null,
      why,
    };
  },
  tool: false,
});

/** What a list says of each: the course it makes, or else what it asks for first. */
async function toListed(db: TransactionClient, proposals: readonly Proposal[]) {
  const names = await findToolNames(
    db,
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

/** The ones nobody decided yet, for a page that only says they wait. */
export async function readWaitingProposals(
  db: CompanyDb,
  { organizationId, take }: { organizationId: string; take: number },
) {
  const rows = await db.teamsProposal.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take,
    where: { state: "waiting" },
  });

  return toListed(prisma, await readProposals(prisma, { organizationId, rows }));
}

/** What waits for somebody's yes, the newest first. */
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
  run: async ({ actor: { organizationId }, db }) => {
    const rows = await db.teamsProposal.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: MAX_LISTED,
      where: { state: { in: ["approved", "waiting"] } },
    });

    const listed = await toListed(prisma, await readProposals(prisma, { organizationId, rows }));
    return listed.map(({ kind: _kind, ...proposal }) => proposal);
  },
  tool: false,
});

/** Somebody opened a lesson or a conversation of it. The page says so once it's on screen, never a read. */
export const openProposalPart = defineTeamsChange({
  input: z.strictObject({ partId: uuidSchema(), proposalId: uuidSchema() }),
  name: "openProposalPart",
  needs: "writes",
  output: z.object({ left: z.int() }),
  reach: "company",
  run: async ({ actor: { organizationId }, db, tx }, { partId, proposalId }) => {
    const proposal = await findProposal(tx, { id: proposalId, organizationId });

    if (!proposal?.parts.some(({ id }) => id === partId)) {
      return notThere();
    }

    const opened = new Set([...proposal.openedIds, partId]);

    await db.teamsProposal.updateMany({
      data: { openedIds: [...opened] },
      where: { id: proposal.id },
    });

    return {
      aboutId: proposal.id,
      after: null,
      before: null,
      output: { left: proposal.parts.filter(({ id }) => !opened.has(id)).length },
    };
  },
  tool: false,
});

/** Somebody says no. Nothing changes, and their AI is told why. */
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

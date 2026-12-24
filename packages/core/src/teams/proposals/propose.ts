import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type z } from "zod";
import { type CompanyCaller } from "../../companies/company-caller";
import { type SystemDb, systemDb } from "../access/system-db";
import { lockCompany } from "../people/_utils/lock-company";
import { type Proposal, findNewCourse, findProposal } from "./find-proposal";
import {
  type ProposalPayload,
  type ProposedTo,
  payloadSchema,
  type proposalInput,
  toProposalKind,
} from "./proposal-contract";

/** An AI that keeps asking would bury what a person still has to read. */
const MAX_WAITING = 50;

type Asked = z.output<typeof proposalInput>;
type Refused = { message: string; status: "invalid" } | { status: "tooManyWaiting" };
type Proposed = { proposalId: string; status: "proposed" };

async function hasTeams(db: SystemDb, to: ProposedTo): Promise<boolean> {
  const ids = to.kind === "teams" ? [...new Set(to.groupIds)] : [];

  return (
    ids.length === 0 || (await db.teamsGroup.count({ where: { id: { in: ids } } })) === ids.length
  );
}

async function isTheirs(
  db: SystemDb,
  { id, kind }: { id: string; kind: "situation" | "training" },
): Promise<boolean> {
  const where = { id, state: { not: "retired" as const } };

  return kind === "training"
    ? (await db.teamsTraining.count({ where })) > 0
    : (await db.teamsSituation.count({ where })) > 0;
}

/** Why what it asks to give can't be. Null when a person can say yes to it. */
async function findGiveProblem(
  db: SystemDb,
  { give, lessons }: { give: ProposalPayload["give"]; lessons: Proposal | null },
): Promise<string | null> {
  if (!give) {
    return null;
  }

  if (!(await hasTeams(db, give.to))) {
    return "give.to: no team of yours has one of those ids. get_workplace has them.";
  }

  const { what } = give;

  if (what.kind === "newCourse") {
    if (!lessons || !findNewCourse(lessons)) {
      return "give.what: newCourse needs the batchId of changes that make one course.";
    }

    return lessons.parts.some(({ isUnwritten }) => isUnwritten)
      ? "give.what: a lesson of that course has no screens. Send every one whole, since nobody can say yes to what isn't there."
      : null;
  }

  const id =
    (what.kind === "training" && what.trainingId) ||
    (what.kind === "situation" && what.situationId) ||
    null;

  return !id ||
    (await isTheirs(db, { id, kind: what.kind === "training" ? "training" : "situation" }))
    ? null
    : "give.what: nothing of yours has that id.";
}

async function findProblem(
  db: SystemDb,
  { lessons, payload }: { lessons: Proposal | null; payload: ProposalPayload },
): Promise<string | null> {
  const { give, message, path } = payload;

  if (message && !(await isTheirs(db, message.about))) {
    return "message.about: nothing of yours has that id.";
  }

  if (message && !(await hasTeams(db, message.to))) {
    return "message.to: no team of yours has one of those ids. get_workplace has them.";
  }

  const things = path?.things ?? [];

  const named = [
    ...things
      .flatMap((thing) => (thing.kind === "learn" ? (thing.trainingId ?? []) : []))
      .map((id) => ({ id, kind: "training" as const })),
    ...things
      .flatMap((thing) => (thing.kind === "practice" ? (thing.situationId ?? []) : []))
      .map((id) => ({ id, kind: "situation" as const })),
  ];

  const isAllTheirs = await Promise.all(named.map((thing) => isTheirs(db, thing)));

  if (isAllTheirs.includes(false)) {
    return "path.things: nothing of yours has one of those ids.";
  }

  return findGiveProblem(db, { give, lessons });
}

/** Its lessons' own proposal, which only whoever's AI sent them adds to, and only while nobody decided. */
async function findLessons(
  tx: TransactionClient,
  { batchId, organizationId, userId }: { batchId: string; organizationId: string; userId: string },
): Promise<Proposal | null> {
  const found = await findProposal(tx, { id: batchId, organizationId });

  const isOpen =
    found?.state === "waiting" && found.fixes.some(({ status }) => status === "proposed");

  return isOpen && found.askedById === userId ? found : null;
}

async function store(
  tx: TransactionClient,
  { caller, input }: { caller: CompanyCaller; input: Asked },
): Promise<Proposed | Refused> {
  const { clientId, organizationId, userId } = caller;
  const { batchId, requestKey, ...asked } = input;
  await lockCompany(tx, organizationId);
  const db = systemDb(tx, organizationId);
  const earlier = await db.teamsProposal.findFirst({ where: { requestKey } });

  if (earlier) {
    return { proposalId: earlier.id, status: "proposed" };
  }

  const lessons = batchId ? await findLessons(tx, { batchId, organizationId, userId }) : null;

  if (batchId && !lessons) {
    return { message: "batchId: no changes of yours wait with that id.", status: "invalid" };
  }

  const payload = payloadSchema.parse(asked);
  const problem = await findProblem(db, { lessons, payload });

  if (problem) {
    return { message: problem, status: "invalid" };
  }

  const kind = toProposalKind(payload);

  if (lessons) {
    await db.teamsProposal.updateMany({
      // Somebody who opened its lessons hasn't seen the conversation that came since, which goes by its own id.
      data: {
        kind,
        openedIds: lessons.openedIds.filter((id) => id !== lessons.id),
        payload,
        requestKey,
      },
      where: { id: lessons.id },
    });

    return { proposalId: lessons.id, status: "proposed" };
  }

  if ((await db.teamsProposal.count({ where: { state: "waiting" } })) >= MAX_WAITING) {
    return { status: "tooManyWaiting" };
  }

  const { id: proposalId } = await db.teamsProposal.create({
    data: { askedById: userId, clientId, kind, payload, requestKey },
  });

  return { proposalId, status: "proposed" };
}

/** Keeps what a company's AI asks for, for a person to read whole. Nothing happens until one says yes. */
export function proposeToTeam(asked: {
  caller: CompanyCaller;
  input: Asked;
}): Promise<Proposed | Refused> {
  return prisma.$transaction((tx) => store(tx, asked));
}

/**
 * Lessons an AI sent wait on the same page as whatever else it asks for, so each batch has a proposal from the
 * start. Asked again for the same batch, it's the same one.
 */
export async function openLessonsProposal({
  batchId,
  caller: { clientId, organizationId, userId },
}: {
  batchId: string;
  caller: CompanyCaller;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await lockCompany(tx, organizationId);
    const db = systemDb(tx, organizationId);

    if ((await db.teamsProposal.count({ where: { batchId } })) > 0) {
      return;
    }

    const fix = await tx.contentFix.findFirst({
      orderBy: { id: "asc" },
      where: { batchId, organizationId },
    });

    await db.teamsProposal.create({
      data: {
        askedById: userId,
        batchId,
        clientId,
        kind: "lessons",
        payload: payloadSchema.parse({ reason: fix?.reason ?? "" }),
        requestKey: `batch:${batchId}`,
      },
    });
  });
}

/** Whoever's AI asked takes it back whole, its lessons too, while nobody decided. */
export async function withdrawProposal({
  id,
  organizationId,
  userId,
}: {
  id: string;
  organizationId: string;
  userId: string;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const [withdrawn] = await systemDb(tx, organizationId).teamsProposal.updateManyAndReturn({
      data: { decidedAt: new Date(), state: "withdrawn" },
      where: { OR: [{ id }, { batchId: id }], askedById: userId, state: "waiting" },
    });

    if (withdrawn?.batchId) {
      await tx.contentFix.updateMany({
        data: { decidedAt: new Date(), deciderId: userId, status: "withdrawn" },
        where: { batchId: withdrawn.batchId, organizationId, status: "proposed" },
      });
    }

    return withdrawn !== undefined;
  });
}

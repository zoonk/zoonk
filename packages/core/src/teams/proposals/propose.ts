import "server-only";
import { type Filter, type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { type z } from "zod";
import { type CompanyCaller } from "../../companies/company-caller";
import { matching } from "../access/matching";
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

async function hasTeams(client: SystemDb, to: ProposedTo): Promise<boolean> {
  const ids = to.kind === "teams" ? [...new Set(to.groupIds)] : [];

  return (
    ids.length === 0 ||
    (await client.$count(tables.teamsGroups, matching.teamsGroups({ id: { in: [...ids] } }))) ===
      ids.length
  );
}

async function isTheirs(
  client: SystemDb,
  { id, kind }: { id: string; kind: "situation" | "training" },
): Promise<boolean> {
  const where = { id, state: { ne: "retired" as const } } satisfies Filter<"teamsTrainings">;

  return kind === "training"
    ? (await client.$count(tables.teamsTrainings, matching.teamsTrainings(where))) > 0
    : (await client.$count(tables.teamsSituations, matching.teamsSituations(where))) > 0;
}

async function findGiveProblem(
  client: SystemDb,
  { give, lessons }: { give: ProposalPayload["give"]; lessons: Proposal | null },
): Promise<string | null> {
  if (!give) {
    return null;
  }

  if (!(await hasTeams(client, give.to))) {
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
    (await isTheirs(client, { id, kind: what.kind === "training" ? "training" : "situation" }))
    ? null
    : "give.what: nothing of yours has that id.";
}

async function findProblem(
  client: SystemDb,
  { lessons, payload }: { lessons: Proposal | null; payload: ProposalPayload },
): Promise<string | null> {
  const { give, message, path } = payload;

  if (message && !(await isTheirs(client, message.about))) {
    return "message.about: nothing of yours has that id.";
  }

  if (message && !(await hasTeams(client, message.to))) {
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

  const isAllTheirs = await Promise.all(named.map((thing) => isTheirs(client, thing)));

  if (isAllTheirs.includes(false)) {
    return "path.things: nothing of yours has one of those ids.";
  }

  return findGiveProblem(client, { give, lessons });
}

/** Only whoever's AI sent the lessons adds to their proposal, and only while nobody decided. */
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
  const client = systemDb(tx, organizationId);
  const earlier = await client.query.teamsProposals.findFirst({ where: { requestKey } });

  if (earlier) {
    return { proposalId: earlier.id, status: "proposed" };
  }

  const lessons = batchId ? await findLessons(tx, { batchId, organizationId, userId }) : null;

  if (batchId && !lessons) {
    return { message: "batchId: no changes of yours wait with that id.", status: "invalid" };
  }

  const payload = payloadSchema.parse(asked);
  const problem = await findProblem(client, { lessons, payload });

  if (problem) {
    return { message: problem, status: "invalid" };
  }

  const kind = toProposalKind(payload);

  if (lessons) {
    await client
      .update(tables.teamsProposals)
      .set({
        kind,
        openedIds: lessons.openedIds.filter((id) => id !== lessons.id),
        payload,
        requestKey,
      })
      .where(eq(tables.teamsProposals.id, lessons.id));

    return { proposalId: lessons.id, status: "proposed" };
  }

  if (
    (await client.$count(tables.teamsProposals, eq(tables.teamsProposals.state, "waiting"))) >=
    MAX_WAITING
  ) {
    return { status: "tooManyWaiting" };
  }

  const { id: proposalId } = foundRow(
    await client
      .insert(tables.teamsProposals)
      .values({ askedById: userId, clientId, kind, payload, requestKey })
      .returning(),
  );

  return { proposalId, status: "proposed" };
}

/** Nothing happens until a person says yes. */
export function proposeToTeam(asked: {
  caller: CompanyCaller;
  input: Asked;
}): Promise<Proposed | Refused> {
  return db.transaction((tx) => store(tx, asked));
}

export async function openLessonsProposal({
  batchId,
  caller: { clientId, organizationId, userId },
}: {
  batchId: string;
  caller: CompanyCaller;
}): Promise<void> {
  await db.transaction(async (tx) => {
    await lockCompany(tx, organizationId);
    const client = systemDb(tx, organizationId);

    if (
      (await client.$count(tables.teamsProposals, eq(tables.teamsProposals.batchId, batchId))) > 0
    ) {
      return;
    }

    const fix = await tx.query.contentFixes.findFirst({
      orderBy: { id: "asc" },
      where: { batchId, organizationId },
    });

    await client
      .insert(tables.teamsProposals)
      .values({
        askedById: userId,
        batchId,
        clientId,
        kind: "lessons",
        payload: payloadSchema.parse({ reason: fix?.reason ?? "" }),
        requestKey: `batch:${batchId}`,
      });
  });
}

/** Only by whoever's AI asked, its lessons too, while nobody decided. */
export async function withdrawProposal({
  id,
  organizationId,
  userId,
}: {
  id: string;
  organizationId: string;
  userId: string;
}): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [withdrawn] = await systemDb(tx, organizationId)
      .update(tables.teamsProposals)
      .set({ decidedAt: new Date(), state: "withdrawn" })
      .where(
        matching.teamsProposals({
          OR: [{ id }, { batchId: id }],
          askedById: userId,
          state: "waiting",
        }),
      )
      .returning();

    if (withdrawn?.batchId) {
      await tx
        .update(tables.contentFixes)
        .set({ decidedAt: new Date(), deciderId: userId, status: "withdrawn" })
        .where(
          matching.contentFixes({ batchId: withdrawn.batchId, organizationId, status: "proposed" }),
        );
    }

    return withdrawn !== undefined;
  });
}

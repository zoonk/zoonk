import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "@zoonk/auth/passkeys/relying-party";
import { db, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type PasskeyHold, passPasskeyGate } from "../../approvals/passkey-gate";
import { type CompanyRefusal } from "../../companies/company-caller";
import { applyApprovedBatch } from "../../content-fixes/_utils/apply-approved-batch";
import { findCompanyId } from "../access/find-company";
import { matching } from "../access/matching";
import { systemDb } from "../access/system-db";
import { type TeamsActor, findTeamsActor, getTeamsActor, holdsNeed } from "../access/teams-actor";
import { hasLivePlan } from "../has-live-plan";
import { shareCompany } from "../people/_utils/lock-company";
import { applyPart } from "./apply-part";
import {
  type Proposal,
  digestProposal,
  findNewCourse,
  findProposal,
  findProposalProblem,
} from "./find-proposal";
import { listParts, reachesPeople } from "./proposal-contract";
import { readyNewCourse } from "./ready-new-course";

type Decided = { status: "applied" } | { reason: string; status: "stopped" };

type Answer =
  | CompanyRefusal
  | Decided
  | PasskeyHold
  | { reason: string; status: "notYet" }
  | { status: "changed" };

type Found = { actor: TeamsActor; proposal: Proposal };

/** Lessons need somebody who writes them, and whatever reaches people somebody who runs the company. */
function mayApprove(actor: TeamsActor, { payload }: Proposal): boolean {
  return holdsNeed(actor, reachesPeople(payload) ? "runs" : "writes");
}

async function findForApprover({
  company,
  proposalId,
}: {
  company: string;
  proposalId: string;
}): Promise<CompanyRefusal | (Found & { status: "found" })> {
  const organizationId = await findCompanyId(db, company);

  if (!organizationId || !isUuid(proposalId)) {
    return { status: "notFound" };
  }

  const actor = await getTeamsActor({ organizationId });

  if (actor.status !== "ready") {
    return actor;
  }

  const proposal = await findProposal(db, { id: proposalId, organizationId });

  if (!proposal) {
    return { status: "notFound" };
  }

  return mayApprove(actor, proposal)
    ? { actor, proposal, status: "found" }
    : { status: "forbidden" };
}

/** Its lessons first, then the rest in order. Each part is applied once, so it can go on from where it stopped. */
async function apply({ actor, proposal }: Found): Promise<Decided> {
  const { batchId, id, organizationId, payload } = proposal;
  const { userId } = actor;

  if (batchId) {
    const { fixes } = await applyApprovedBatch({
      batchId,
      deciderId: userId,
      scope: {
        kind: "company",
        organizationId,
        product: "teams",
        runs: holdsNeed(actor, "runs"),
        seesTeam: true,
      },
    });

    if (fixes.some(({ status }) => status === "stale")) {
      return { reason: "contentChanged", status: "stopped" };
    }

    // One that failed stays approved, and going on tries it again.
    if (fixes.some(({ status }) => status === "approved")) {
      return { reason: "unfinished", status: "stopped" };
    }
  }

  const courseId = findNewCourse(proposal);

  if (courseId) {
    await readyNewCourse({ courseId, organizationId });
  }

  for (const [index, part] of listParts(payload).entries()) {
    // oxlint-disable-next-line no-await-in-loop -- A course is there before it's given.
    const reason = await applyPart({ actor, courseId, index, part, payload, proposalId: id });

    if (reason) {
      return { reason, status: "stopped" };
    }
  }

  await systemDb(db, organizationId)
    .update(tables.teamsProposals)
    .set({ state: "applied" })
    .where(matching.teamsProposals({ id, state: "approved" }));

  return { status: "applied" };
}

/**
 * On everything at once. False when something in it was decided or changed a moment before, or whoever says
 * it may not anymore.
 */
async function saveYes({ actor, proposal }: Found, digest: string): Promise<boolean> {
  const { fixes, id, organizationId } = proposal;
  const waiting = fixes.filter(({ status }) => status === "proposed").map((fix) => fix.id);

  return db.transaction(async (tx) => {
    await shareCompany(tx, organizationId);
    const still = await findTeamsActor(tx, actor);

    if (!still || !mayApprove(still, proposal)) {
      return false;
    }

    const count =
      (
        await systemDb(tx, organizationId)
          .update(tables.teamsProposals)
          .set({ decidedAt: new Date(), decidedById: actor.personId, digest, state: "approved" })
          .where(
            matching.teamsProposals({
              id,
              state: "waiting",
              updatedAt: { eq: proposal.updatedAt },
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      return false;
    }

    const approved = await tx
      .update(tables.contentFixes)
      .set({ deciderId: actor.userId, status: "approved" })
      .where(
        matching.contentFixes({ id: { in: [...waiting] }, organizationId, status: "proposed" }),
      );

    if ((approved.rowCount ?? 0) !== waiting.length) {
      throw new Error("Something in this proposal was decided while somebody approved it.");
    }

    return true;
  });
}

/**
 * By the person's own passkey. Without `approval` it answers what the passkey signs. `reviewed` is the
 * page's: `changed` means that isn't what waits now, so they read it again.
 */
export async function approveProposal({
  approval,
  company,
  proposalId,
  reviewed,
}: {
  approval?: PasskeyAssertion;
  company: string;
  proposalId: string;
  reviewed: string;
}): Promise<Answer> {
  const found = await findForApprover({ company, proposalId });

  if (found.status !== "found") {
    return found;
  }

  const { actor, proposal } = found;
  const problem = findProposalProblem(proposal);

  if (problem) {
    return { reason: problem, status: "notYet" };
  }

  if (digestProposal(proposal, actor) !== reviewed) {
    return { status: "changed" };
  }

  if (!(await hasLivePlan(proposal.organizationId))) {
    return { reason: "noPlan", status: "notYet" };
  }

  const gate = await passPasskeyGate({
    approval,
    identifier: `teams-proposal:${proposal.id}:${reviewed}`,
    origin: PASSKEY_REGISTRATION_ORIGIN,
    userId: actor.userId,
  });

  if (gate.status !== "approved") {
    return gate;
  }

  return (await saveYes(found, reviewed)) ? apply(found) : { status: "changed" };
}

/** Only for the same person who said yes, after a crash or a refusal left it unfinished. */
export async function resumeProposal(asked: {
  company: string;
  proposalId: string;
}): Promise<CompanyRefusal | Decided> {
  const found = await findForApprover(asked);

  if (found.status !== "found") {
    return found;
  }

  const { decidedById, state } = found.proposal;

  return state === "approved" && decidedById === found.actor.personId
    ? apply(found)
    : { status: "notFound" };
}

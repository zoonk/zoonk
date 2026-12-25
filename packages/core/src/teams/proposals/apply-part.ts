import "server-only";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { type TeamsCapability } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { saveTeamsChange } from "../access/run-teams-capability";
import { systemDb } from "../access/system-db";
import { type TeamsActor } from "../access/teams-actor";
import { stopWith, toOutcome } from "../access/teams-answer";
import { give } from "../giving/give";
import { makePath } from "../path/make-path";
import { shareCompany } from "../people/_utils/lock-company";
import { writeToPeople } from "../results/write-to-people";
import { approveTraining } from "../trainings/change-training";
import { makeSentSituation } from "./make-sent-situation";
import { type ProposalPayload, type listParts } from "./proposal-contract";

type Applying = {
  actor: TeamsActor;
  courseId: string | null;
  index: number;
  part: ReturnType<typeof listParts>[number];
  payload: ProposalPayload;
  proposalId: string;
};

type Step = { capability: Extract<TeamsCapability, { kind: "change" }>; sent: object };

async function findNewTraining(
  tx: TransactionClient,
  { courseId, organizationId }: { courseId: string | null; organizationId: string },
) {
  return courseId
    ? systemDb(tx, organizationId).query.teamsTrainings.findFirst({
        where: { editions: { courseId } },
      })
    : null;
}

async function toGiving(
  tx: TransactionClient,
  { actor: { organizationId }, courseId, payload }: Applying,
): Promise<Step[]> {
  if (!payload.give) {
    return [];
  }

  const { to, what, ...how } = payload.give;

  const sent = {
    ...how,
    to: to.kind === "everyone" ? to : { groupIds: to.groupIds, kind: "some" },
  };

  if (what.kind !== "newCourse") {
    return [{ capability: give, sent: { ...sent, what } }];
  }

  const training = await findNewTraining(tx, { courseId, organizationId });
  const trainingId = training?.id;

  return [
    ...(training?.state === "draft" ? [{ capability: approveTraining, sent: { trainingId } }] : []),
    { capability: give, sent: { ...sent, what: { kind: "training", trainingId } } },
  ];
}

async function toMessage(
  tx: TransactionClient,
  { actor: { organizationId }, payload: { message } }: Applying,
): Promise<Step[]> {
  if (!message) {
    return [];
  }

  const { about, to, words } = message;

  const works = await systemDb(tx, organizationId).$groups(
    tables.teamsWorks,
    { by: ["personId"] },
    matching.teamsWorks({
      doneOn: { isNull: true },
      person: {
        leftOn: { isNull: true },
        ...(to.kind === "teams" && { groups: { groupId: { in: [...to.groupIds] } } }),
      },
      ...(about.kind === "training" ? { trainingId: about.id } : { situationId: about.id }),
    }),
  );

  const personIds = works.map(({ personId }) => personId);

  return personIds.length > 0
    ? [{ capability: writeToPeople, sent: { about, personIds, words } }]
    : [];
}

async function toSteps(tx: TransactionClient, applying: Applying): Promise<Step[]> {
  switch (applying.part) {
    case "give":
      return toGiving(tx, applying);
    case "message":
      return toMessage(tx, applying);
    case "path":
      return [{ capability: makePath, sent: { from: { ...applying.payload.path, kind: "rows" } } }];
    case "situation":
      return [{ capability: makeSentSituation, sent: applying.payload.situation ?? {} }];
    default:
      return applying.part satisfies never;
  }
}

/**
 * As whoever said yes, through the same capability their own page uses, in the write that counts it. Answers
 * why it couldn't, or null once it's done.
 */
export async function applyPart(applying: Applying): Promise<string | null> {
  const { actor, index, proposalId } = applying;
  const { organizationId, userId } = actor;
  const caller = { clientId: DASHBOARD_CLIENT, organizationId, userId };

  const outcome = await db
    .transaction(async (tx) => {
      await shareCompany(tx, organizationId);

      const count =
        (
          await systemDb(tx, organizationId)
            .update(tables.teamsProposals)
            .set({ appliedParts: index + 1 })
            .where(
              matching.teamsProposals({ appliedParts: index, id: proposalId, state: "approved" }),
            )
        ).rowCount ?? 0;

      const steps = count > 0 ? await toSteps(tx, applying) : [];

      for (const { capability, sent } of steps) {
        // oxlint-disable-next-line no-await-in-loop -- Each step reads what the one before it wrote.
        const saved = await saveTeamsChange(tx, { caller, capability, sent });

        if (saved.status !== "ready") {
          stopWith(saved);
        }
      }

      return null;
    })
    // oxlint-disable-next-line zoonk/no-silent-catch -- `toOutcome` throws again what isn't a refusal.
    .catch((error: unknown) => toOutcome(error));

  if (!outcome) {
    return null;
  }

  return "reason" in outcome ? outcome.reason : outcome.status;
}

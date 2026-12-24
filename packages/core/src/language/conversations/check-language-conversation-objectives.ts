import "server-only";
import { type LanguageConversation, listOf, prisma } from "@zoonk/db";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getLearnerSession } from "../../users/get-session";
import { readSavedScenario } from "./_utils/conversation-view";
import { findFinishedMockParts } from "./_utils/finished-mock-parts";
import { saidGoodbye } from "./_utils/goodbye-check";
import {
  type LanguageConversationObjectiveCheck,
  type LanguageConversationObjectiveCheckInput,
} from "./conversation-contract";
import { getMetObjectives } from "./conversation-rules";
import { findOwnedConversation } from "./get-language-conversation";

/** The exchange before a check's new turns, so a short answer reads with its question. */
const CONTEXT_TURNS = 2;

/** About the exchanges a minute of talk holds; past them, the call's review still reads it all. */
const CHECKS_PER_CALL_MINUTE = 4;

/**
 * Claims the turns after the ones the connection's checks have read, from exactly the count this
 * request read, before the model runs: a transcript sent again or at once asks no model, and a
 * call's checks read its transcript about once, a few times a minute at most.
 */
async function checkNewTurns({
  connectionId,
  row,
  ...check
}: Parameters<typeof saidGoodbye>[0] & {
  connectionId: string;
  row: Pick<LanguageConversation, "checkedConnectionId" | "checkedTurns" | "id" | "minutes">;
}): Promise<boolean> {
  const checked = row.checkedConnectionId === connectionId ? row.checkedTurns : 0;

  if (check.turns.length <= checked) {
    return false;
  }

  const count = await prisma.orm.public.LanguageConversation.where({
    checkedConnectionId: row.checkedConnectionId,
    checkedTurns: row.checkedTurns,
    id: row.id,
  })
    .where((saved) => saved.objectiveChecks.lt(row.minutes * CHECKS_PER_CALL_MINUTE))
    .updateAndCount((saved, { fns }) => ({
      checkedConnectionId: connectionId,
      checkedTurns: check.turns.length,
      objectiveChecks: fns.add(saved.objectiveChecks, 1),
    }));

  if (count === 0) {
    return false;
  }

  const turns = check.turns.slice(Math.max(0, checked - CONTEXT_TURNS));
  return saidGoodbye({ ...check, row, turns });
}

export type CheckLanguageConversationObjectivesResult =
  | { check: LanguageConversationObjectiveCheck; status: "ready" }
  | { status: "conversationEnded" | "invalid" | "notFound" | "unauthorized" };

export async function checkLanguageConversationObjectives({
  conversationId,
  input,
}: {
  conversationId: string;
  input: LanguageConversationObjectiveCheckInput;
}): Promise<CheckLanguageConversationObjectivesResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const owned = await findOwnedConversation({
    conversationId,
    organizationId: session.site?.organizationId,
    userId,
  });

  if (!owned) {
    return { status: "notFound" };
  }

  const { row } = owned;
  const scenario = readSavedScenario(row);

  if (row.status !== "ready") {
    return { status: "conversationEnded" };
  }

  if (!scenario) {
    return { status: "invalid" };
  }

  const [connection] = await prisma.orm.public.LiveCallConnection.where({
    conversationId: row.id,
    id: input.connectionId,
    state: "live",
    userId,
  })
    .select("id")
    .updateAll({ lastActiveAt: new Date() });

  if (!connection) {
    return { status: "invalid" };
  }

  const { closed, finished } = scenario.mock
    ? findFinishedMockParts({ ended: false, parts: scenario.mock.parts, turns: input.turns })
    : { closed: false, finished: [] };

  // The examiner's closing is the test's goodbye: the app hangs up without asking for another.
  const goodbye =
    closed ||
    (!scenario.examTask &&
      (await checkNewTurns({ connectionId: connection.id, row, turns: input.turns, userId })));

  if (!scenario.objectives) {
    return { check: { goodbye }, status: "ready" };
  }

  const saved = listOf(row.objectivesMet);

  const labels = finished.every((label) => saved.includes(label))
    ? saved
    : await writeLearnerChange({ userId }, async (tx) => {
        const current = await tx.orm.public.LanguageConversation.where({ id: row.id })
          .select("objectivesMet", "status")
          .firstOrThrow();

        const met = listOf(current.objectivesMet);
        const fresh = finished.filter((label) => !met.includes(label));

        if (current.status !== "ready" || fresh.length === 0) {
          return unchanged(met);
        }

        const count = await tx.orm.public.LanguageConversation.where({
          id: row.id,
          status: "ready",
        }).updateAndCount({ objectivesMet: [...met, ...fresh] });

        return count > 0 ? [...met, ...fresh] : unchanged(met);
      });

  const objectivesMet = getMetObjectives({ labels, objectives: scenario.objectives });

  return { check: { goodbye, objectivesMet }, status: "ready" };
}

import "server-only";
import { type TransactionClient, foundRow, matching, tables } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { isTTSSupportedLanguage, toCanonicalLanguage } from "@zoonk/utils/languages";
import { isValidLocale } from "@zoonk/utils/locale";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { toOwnTier } from "../entitlements/_utils/claim-payer";
import {
  type EntitlementViewer,
  getEntitlementViewerFor,
} from "../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { type RefusedUsage } from "../entitlements/contract";
import { includesSkillTests } from "../entitlements/limits";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { areTestCallsAvailable } from "../live-calls/_utils/live-call-providers";
import { BANK_COST_MICROS } from "./bank-spend";
import { findTestLanguage, levelKey, ownUser, progress } from "./levels";
import { type BankRequest, pickBank } from "./question-bank";
import { type SkillTestStart, passRules } from "./skill-test-contract";
import { reserveTalk } from "./talk";

const MINUTE_MS = 60_000;

type StartResult =
  | { status: "unauthorized" | "notFound" | "retryLater" | "passed" | "paused" | "plusRequired" }
  | { status: "refused"; decision: RefusedUsage }
  | { status: "write"; request: BankRequest; userId: string }
  | { status: "ready"; id: string };

async function admitWriter(
  tx: TransactionClient,
  viewer: EntitlementViewer,
  request: BankRequest,
  targetId: string,
): Promise<StartResult> {
  const { userId } = viewer;

  const { decision, recordId } = await claimUsageInWrite({
    costMicros: BANK_COST_MICROS,
    kind: "assist",
    targetId,
    transaction: tx,
    viewer,
  });

  if (decision.status === "unauthorized") {
    return decision;
  }

  return decision.status === "allowed"
    ? { request: { ...request, reservationId: foundRow(recordId) }, status: "write", userId }
    : { decision, status: "refused" };
}

export async function startSkillTest(asked: SkillTestStart): Promise<StartResult> {
  const userId = await ownUser();

  if (!userId) {
    return { status: "unauthorized" };
  }

  const input = { ...asked, language: await findTestLanguage(asked) };
  const { language, target, profileSkillId } = input;

  if (
    !isValidLocale(language) ||
    (target.kind === "languageLevel" &&
      (!isTTSSupportedLanguage(target.targetLanguage) ||
        target.targetLanguage !== toCanonicalLanguage(target.targetLanguage)))
  ) {
    return { status: "notFound" };
  }

  const key = levelKey(target);
  const kind = target.kind;

  const opened = await writeLearnerChange<StartResult>({ userId }, async (tx) => {
    const history = await tx.query.skillTests.findMany({
      orderBy: { startedAt: "desc" },
      where: { key, kind, userId },
    });

    const { openId, retryAt, testedAt } = progress(history, target);

    if (openId) {
      return unchanged({ id: openId, status: "ready" });
    }

    if (testedAt || retryAt) {
      return unchanged({ status: testedAt ? "passed" : "retryLater" });
    }

    const viewer = await getEntitlementViewerFor(userId, tx);

    if (!viewer) {
      return unchanged({ status: "unauthorized" });
    }

    // One already started goes on after a subscription ends: only the next start needs one. It's
    // their own, as their page is, never the one of a company that pays for what they learn alone.
    if (!includesSkillTests(toOwnTier(viewer))) {
      return unchanged({ status: "plusRequired" });
    }

    // Before anything is written or held for a test they couldn't take.
    if (kind === "languageLevel" && !areTestCallsAvailable()) {
      return unchanged({ status: "paused" });
    }

    const bank = await pickBank(tx, input, history);

    if (!bank) {
      return unchanged({ status: "notFound" });
    }

    const { request, questions } = bank;
    const targetId = getHashedUuid(`skill-test:${request.scope}:${history.length}`);

    if (request.batches.length > 0 || request.languageBatches.length > 0) {
      const admission = await admitWriter(tx, viewer, request, targetId);
      return admission.status === "write" ? admission : unchanged(admission);
    }

    // A learner who joined someone else's run owes neither its spend nor a start for writing it.
    await tx
      .delete(tables.usageRecords)
      .where(
        matching.usageRecords({ countedAt: { isNull: true }, kind: "assist", targetId, userId }),
      );

    const talk =
      target.kind === "languageLevel"
        ? await reserveTalk(tx, viewer, language, target, questions)
        : null;

    if (talk && talk.status !== "reserved") {
      return unchanged(talk);
    }

    const minutes = input.moreTime ? passRules.extendedMinutes : passRules.minutes;
    const startedAt = new Date();
    const dueAt = new Date(startedAt.getTime() + minutes * MINUTE_MS);

    const sitting = foundRow(
      await tx
        .insert(tables.skillTests)
        .values({
          ...target,
          asked: questions.length,
          conversationId: talk?.id,
          dueAt,
          key,
          language,
          minutes,
          profileSkillId,
          questions,
          startedAt,
          userId,
        })
        .returning({ id: tables.skillTests.id }),
    );

    return { id: sitting.id, status: "ready" };
  });

  if (opened.status === "write" || opened.status === "ready") {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return opened;
}

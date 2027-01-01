import {
  type Filter,
  db,
  eq,
  foundRow,
  isTransactionConflictError,
  isUniqueConstraintError,
  jsonAt,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { lockLearner, markPlanInputsChanged } from "@zoonk/db/learner-writes";
import { safeAsync } from "@zoonk/utils/error";
import { issueEarnedCertificates } from "../certificate-issuance";
import { startOwedWork } from "../owed-work";
import { moveKeyedRows } from "./_utils/merge-keyed-rows";
import { mergeLanguageLevels } from "./_utils/merge-language-levels";
import { mergeOnboardingMissions } from "./_utils/merge-onboarding-missions";
import { mergeProfileAnswers } from "./_utils/merge-profile-answers";
import {
  mergeDailyProgress,
  mergeLearningProfile,
  mergeUserProgress,
} from "./_utils/merge-progress";
import { mergeStudyReminder } from "./_utils/merge-study-reminder";
import { moveFollowUps } from "./_utils/move-follow-ups";
import { movePrivateCourses } from "./_utils/move-private-courses";
import { movePrivateKeys } from "./_utils/move-private-keys";
import { type GuestLinkContext } from "./_utils/move-rows";
import { moveTutorThreads } from "./_utils/move-tutor-threads";
import { loadGuestLinkSink } from "./guest-link-sink";

const TRANSFER_ATTEMPTS = 3;

/** The move waits for writers that may each hold their locks for the default limit, and failing it refuses the login. */
const TRANSFER_TIMEOUT_MS = 30_000;

/** `plansChanged`: another link moved a goal into the account while this one waited, so it starts over to mark that plan. */
class LinkRollbackError extends Error {
  readonly reason: "alreadyLinked" | "plansChanged";

  constructor(reason: LinkRollbackError["reason"]) {
    super(`Guest link rolled back: ${reason}`);
    this.name = "LinkRollbackError";
    this.reason = reason;
  }
}

function isLinkRollbackError(error: unknown, reason: LinkRollbackError["reason"]) {
  return error instanceof LinkRollbackError && error.reason === reason;
}

/** A unique-key clash is a tutor thread the account started mid-move, which the retry joins. */
function isRetryableTransferError(error: unknown) {
  return (
    isLinkRollbackError(error, "plansChanged") ||
    isTransactionConflictError(error) ||
    isUniqueConstraintError(error)
  );
}

/** Locks the plans, then the account, before any domain lock, in the order every learner writer locks them. */
async function markAccountChanged({ guestUserId, transaction, userId }: GuestLinkContext) {
  const userIds = [userId, guestUserId];

  const markedPlanIds = new Set(await markPlanInputsChanged(transaction, { userIds }));

  await lockLearner(transaction, { userId });

  const plans = await transaction.query.plans.findMany({
    columns: { id: true },
    where: { goal: { userId: { in: [...userIds] } } },
  });

  if (plans.some((plan) => !markedPlanIds.has(plan.id))) {
    throw new LinkRollbackError("plansChanged");
  }
}

async function moveOwnedRows({ guestUserId, transaction, userId }: GuestLinkContext) {
  const fromGuest = { userId: guestUserId } satisfies Filter<"goals">;
  const toAccount = { userId };
  const ownedByGuest = { ownerId: guestUserId } satisfies Filter<"skills">;
  const ownedByAccount = { ownerId: userId };

  await transaction.execute(sql`
    WITH dropped AS (
      DELETE FROM skill_tests AS guest USING skill_tests AS account
      WHERE guest.user_id = ${guestUserId}::uuid AND account.user_id = ${userId}::uuid
        AND guest.finished_at IS NULL AND account.finished_at IS NULL
        AND guest.kind = account.kind AND guest.key = account.key
      RETURNING guest.id, guest.conversation_id
    ), dropped_answers AS (
      DELETE FROM attempts WHERE user_id = ${guestUserId}::uuid
        AND focus_test_id IN (SELECT id FROM dropped)
    )
    DELETE FROM language_conversations WHERE user_id = ${guestUserId}::uuid
      AND id IN (SELECT conversation_id FROM dropped)
  `);

  await Promise.all([
    transaction.execute(sql`
      UPDATE users SET guest_ids = array_append(guest_ids, ${guestUserId}::uuid)
      WHERE id = ${userId}::uuid
    `),
    // Sign-in keeps goals already started on either side. The combined count limits the next start or resume.
    transaction.update(tables.goals).set(toAccount).where(matching.goals(fromGuest)),
    transaction
      .update(tables.onboardingDrafts)
      .set(toAccount)
      .where(matching.onboardingDrafts(fromGuest)),
    transaction
      .update(tables.studySessions)
      .set(toAccount)
      .where(matching.studySessions(fromGuest)),
    transaction
      .update(tables.writingAdmissions)
      .set(toAccount)
      .where(matching.writingAdmissions(fromGuest)),
    transaction.update(tables.attempts).set(toAccount).where(matching.attempts(fromGuest)),
    transaction.update(tables.skillTests).set(toAccount).where(matching.skillTests(fromGuest)),
    transaction.update(tables.testOuts).set(toAccount).where(matching.testOuts(fromGuest)),
    transaction.update(tables.mistakes).set(toAccount).where(matching.mistakes(fromGuest)),
    transaction.update(tables.memoryFacts).set(toAccount).where(matching.memoryFacts(fromGuest)),
    transaction
      .update(tables.teachingChanges)
      .set(toAccount)
      .where(matching.teachingChanges(fromGuest)),
    transaction
      .update(tables.learnerSayings)
      .set(toAccount)
      .where(matching.learnerSayings(fromGuest)),
    transaction.execute(sql`
      UPDATE learning_events
      SET user_id = ${userId}::uuid,
          content_ids = CASE WHEN kind IN ('lesson', 'review') AND content_ids ? 'lessonId'
            THEN content_ids || jsonb_build_object('guestId', ${guestUserId}::text)
            ELSE content_ids END
      WHERE user_id = ${guestUserId}::uuid
    `),
    transaction.update(tables.feedback).set(toAccount).where(matching.feedback(fromGuest)),
    transaction
      .update(tables.reports)
      .set({ reporterId: userId })
      .where(matching.reports({ reporterId: guestUserId })),
    transaction.update(tables.aiCalls).set(toAccount).where(matching.aiCalls(fromGuest)),
    transaction
      .update(tables.evaluationRuns)
      .set(toAccount)
      .where(matching.evaluationRuns(fromGuest)),
    transaction
      .update(tables.languageConversations)
      .set(toAccount)
      .where(matching.languageConversations(fromGuest)),
    transaction
      .update(tables.mistakePatterns)
      .set(toAccount)
      .where(matching.mistakePatterns(fromGuest)),
    transaction.update(tables.spokenTakes).set(toAccount).where(matching.spokenTakes(fromGuest)),
    transaction
      .update(tables.modelGrades)
      .set(toAccount)
      .where(
        matching.modelGrades({
          ...fromGuest,
          RAW: (row) => jsonAt(row.result, ["lessonRecordingKey"]).isNotNull(),
        }),
      ),
    transaction
      .update(tables.learnerCallScenarios)
      .set(toAccount)
      .where(matching.learnerCallScenarios(fromGuest)),
    transaction
      .update(tables.liveCallConnections)
      .set(toAccount)
      .where(matching.liveCallConnections(fromGuest)),
    transaction
      .update(tables.sourceUploads)
      .set(toAccount)
      .where(matching.sourceUploads(fromGuest)),
    transaction.update(tables.workClaims).set(toAccount).where(matching.workClaims(fromGuest)),
    transaction.update(tables.mockExams).set(toAccount).where(matching.mockExams(fromGuest)),
    transaction.update(tables.examResults).set(toAccount).where(matching.examResults(fromGuest)),
    transaction
      .update(tables.sourceRedirects)
      .set(toAccount)
      .where(matching.sourceRedirects(fromGuest)),
    transaction.update(tables.skills).set(ownedByAccount).where(matching.skills(ownedByGuest)),
    transaction.update(tables.chapters).set(ownedByAccount).where(matching.chapters(ownedByGuest)),
    transaction.update(tables.lessons).set(ownedByAccount).where(matching.lessons(ownedByGuest)),
    transaction
      .update(tables.mediaAssets)
      .set(ownedByAccount)
      .where(matching.mediaAssets(ownedByGuest)),
    transaction.update(tables.mindMaps).set(ownedByAccount).where(matching.mindMaps(ownedByGuest)),
    transaction.update(tables.sources).set(ownedByAccount).where(matching.sources(ownedByGuest)),
    transaction.update(tables.exams).set(ownedByAccount).where(matching.exams(ownedByGuest)),
    transaction
      .update(tables.examBlueprints)
      .set(ownedByAccount)
      .where(matching.examBlueprints(ownedByGuest)),
  ]);
}

async function moveGuestData({
  attempt = 1,
  guestSessionId,
  guestUserId,
  sessionId,
  userId,
}: {
  attempt?: number;
  guestSessionId?: string;
  guestUserId: string;
  sessionId?: string;
  userId: string;
}): Promise<{ owesWork: boolean }> {
  const finishLink = await loadGuestLinkSink();

  const result = await safeAsync(() =>
    db.transaction(
      async (transaction) => {
        const context = { guestUserId, transaction, userId };

        await markAccountChanged(context);

        // The home lock comes before any user foreign-key lock, as in every writer.
        await lockCourseHome({ homeId: userId, transaction });

        // Locking the guest row before moving any table lets existing writers finish first; later
        // ones wait until removal and then fail their foreign key.
        const guests = (
          await transaction.execute<{ id: string }>(sql`
      SELECT id FROM users
      WHERE id = ${guestUserId}::uuid AND is_anonymous
      FOR UPDATE
    `)
        ).rows;

        if (guests.length === 0) {
          throw new LinkRollbackError("alreadyLinked");
        }

        const guestGoals = await transaction.query.goals.findMany({
          columns: { id: true },
          where: { userId: guestUserId },
        });

        await mergeOnboardingMissions(context);
        await moveTutorThreads(context);
        await movePrivateCourses(context);
        const guestAnswers = await mergeProfileAnswers(context);
        await moveOwnedRows(context);
        await movePrivateKeys(context);
        await moveKeyedRows(context);
        await issueEarnedCertificates(transaction, { now: new Date(), plus: "check", userId });
        await mergeLanguageLevels(context);

        // Lifetime progress before the day, in the order settlements lock them.
        await mergeUserProgress(context);
        await mergeDailyProgress(context);
        await mergeLearningProfile({ ...context, ...guestAnswers, sessionId });
        await mergeStudyReminder({ ...context, guestSessionId, sessionId });
        const movedWork = await moveFollowUps(context);

        const linkWork = await finishLink(transaction, {
          goalIds: guestGoals.map((goal) => goal.id),
          userId,
        });

        // Removed here, not in Better Auth's post-link cleanup, so no course is created for the guest in between.
        foundRow(
          await transaction
            .delete(tables.users)
            .where(eq(tables.users.id, guestUserId))
            .returning({ id: tables.users.id }),
        );

        return { owesWork: movedWork || linkWork };
      },
      { timeoutMs: TRANSFER_TIMEOUT_MS },
    ),
  );

  if (!result.error) {
    return result.data;
  }

  if (isLinkRollbackError(result.error, "alreadyLinked")) {
    return { owesWork: false };
  }

  if (attempt < TRANSFER_ATTEMPTS && isRetryableTransferError(result.error)) {
    return moveGuestData({ attempt: attempt + 1, guestSessionId, guestUserId, sessionId, userId });
  }

  throw result.error;
}

export async function linkGuestAccount({
  account,
  guestSessionId,
  guestUserId,
  sessionId,
}: {
  account: { id: string };
  guestSessionId?: string;
  guestUserId: string;
  sessionId?: string;
}) {
  if (guestUserId === account.id) {
    return;
  }

  const { owesWork } = await moveGuestData({
    guestSessionId,
    guestUserId,
    sessionId,
    userId: account.id,
  });

  if (owesWork) {
    await startOwedWork(account.id);
  }
}

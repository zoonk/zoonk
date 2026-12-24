import { eq, jsonAt, matching, sql, tables } from "@zoonk/db";
import { type GuestLinkContext } from "./merge-keyed-rows";

export async function mergeProfileAnswers({ guestUserId, transaction, userId }: GuestLinkContext) {
  const accountAnswers = await transaction.query.profileAnswers.findMany({ where: { userId } });

  const guestAnswers = await transaction.query.profileAnswers.findMany({
    where: { userId: guestUserId },
  });

  const accountQuestions = new Set(accountAnswers.map((answer) => answer.question));

  // Prisma reads an empty `OR` here as matching every guest profile fact, not none.
  if (accountQuestions.size > 0) {
    await transaction
      .delete(tables.memoryFacts)
      .where(
        matching.memoryFacts({
          AND: [
            { RAW: (row) => jsonAt(row.sourceRef, ["kind"]).eq("profile") },
            {
              OR: [...accountQuestions].map((question) => ({
                RAW: (row) => jsonAt(row.sourceRef, ["id"]).eq(question),
              })),
            },
          ],
          userId: guestUserId,
        }),
      );
  }

  if (accountQuestions.has("conditions")) {
    await transaction
      .delete(tables.learnerConditions)
      .where(eq(tables.learnerConditions.userId, guestUserId));
  }

  const takeGuestAddressForm =
    !accountQuestions.has("addressForm") &&
    guestAnswers.some((answer) => answer.question === "addressForm");

  await transaction.execute(sql`
    WITH guest_rows AS (
      DELETE FROM profile_answers WHERE user_id = ${guestUserId}::uuid RETURNING *
    )
    INSERT INTO profile_answers (id, user_id, question, version, outcome, answered_at)
    SELECT id, ${userId}::uuid, question, version, outcome, answered_at FROM guest_rows
    ORDER BY question ON CONFLICT (user_id, question) DO NOTHING
  `);

  await transaction.execute(sql`
    WITH guest_rows AS (
      DELETE FROM learner_conditions WHERE user_id = ${guestUserId}::uuid RETURNING *
    )
    INSERT INTO learner_conditions (id, user_id, condition, note, created_at)
    SELECT id, ${userId}::uuid, condition, note, created_at FROM guest_rows
    ORDER BY condition ON CONFLICT (user_id, condition) DO NOTHING
  `);

  return {
    takeGuestAddressForm,
    takeGuestTools: !accountQuestions.has("work") && !accountQuestions.has("studies"),
  };
}

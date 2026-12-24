import { and, executeSql, jsonAt, or, sql } from "@zoonk/db";
import { type GuestLinkContext } from "./merge-keyed-rows";

export async function mergeProfileAnswers({ guestUserId, transaction, userId }: GuestLinkContext) {
  const accountAnswers = await transaction.orm.public.ProfileAnswer.where({ userId }).all();

  const guestAnswers = await transaction.orm.public.ProfileAnswer.where({
    userId: guestUserId,
  }).all();

  const accountQuestions = new Set(accountAnswers.map((answer) => answer.question));

  if (accountQuestions.size > 0) {
    await transaction.orm.public.MemoryFact.where({ userId: guestUserId })
      .where((row, tools) =>
        and(
          jsonAt(tools, row.sourceRef, ["kind"]).eq("profile"),
          or(
            ...[...accountQuestions].map((question) =>
              jsonAt(tools, row.sourceRef, ["id"]).eq(question),
            ),
          ),
        ),
      )
      .deleteAndCount();
  }

  if (accountQuestions.has("conditions")) {
    await transaction.orm.public.LearnerCondition.where({ userId: guestUserId }).deleteAndCount();
  }

  const takeGuestAddressForm =
    !accountQuestions.has("addressForm") &&
    guestAnswers.some((answer) => answer.question === "addressForm");

  await executeSql(
    sql`
    WITH guest_rows AS (
      DELETE FROM profile_answers WHERE user_id = ${guestUserId}::uuid RETURNING *
    )
    INSERT INTO profile_answers (id, user_id, question, version, outcome, answered_at)
    SELECT id, ${userId}::uuid, question, version, outcome, answered_at FROM guest_rows
    ORDER BY question ON CONFLICT (user_id, question) DO NOTHING
  `,
    transaction,
  );

  await executeSql(
    sql`
    WITH guest_rows AS (
      DELETE FROM learner_conditions WHERE user_id = ${guestUserId}::uuid RETURNING *
    )
    INSERT INTO learner_conditions (id, user_id, condition, note, created_at)
    SELECT id, ${userId}::uuid, condition, note, created_at FROM guest_rows
    ORDER BY condition ON CONFLICT (user_id, condition) DO NOTHING
  `,
    transaction,
  );

  return {
    takeGuestAddressForm,
    takeGuestTools: !accountQuestions.has("work") && !accountQuestions.has("studies"),
  };
}

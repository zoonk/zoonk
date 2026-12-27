import { eq, jsonAt, matching, tables } from "@zoonk/db";
import { type GuestLinkContext, moveRows } from "./move-rows";

export async function mergeProfileAnswers(context: GuestLinkContext) {
  const { guestUserId, transaction, userId } = context;
  const accountAnswers = await transaction.query.profileAnswers.findMany({ where: { userId } });

  const guestAnswers = await transaction.query.profileAnswers.findMany({
    where: { userId: guestUserId },
  });

  const accountQuestions = new Set(accountAnswers.map((answer) => answer.question));

  // An empty `OR` throws.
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

  await moveRows(context, { key: [tables.profileAnswers.question], table: tables.profileAnswers });

  await moveRows(context, {
    key: [tables.learnerConditions.condition],
    table: tables.learnerConditions,
  });

  return {
    takeGuestAddressForm,
    takeGuestTools: !accountQuestions.has("work") && !accountQuestions.has("studies"),
  };
}

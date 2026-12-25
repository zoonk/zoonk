import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";

/** Its research waits for the learner to say whose exam it is. */
export async function goalAwaitingCountry() {
  const user = await userFixture();

  return goalFixture({
    details: { answered: [], countryDependent: true, examName: "Civil service exam" },
    kind: "exam",
    planRevealedAt: null,
    userId: user.id,
  });
}

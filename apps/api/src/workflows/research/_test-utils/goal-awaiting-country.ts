import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";

export async function goalAwaitingCountry() {
  const user = await userFixture();

  return goalFixture({
    details: { answered: [], countryDependent: true, examName: "Civil service exam" },
    kind: "exam",
    planRevealedAt: null,
    userId: user.id,
  });
}

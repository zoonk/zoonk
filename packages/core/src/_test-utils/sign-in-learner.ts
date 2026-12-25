import { db, eq, tables } from "@zoonk/db";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { mockGuestSession, mockSession } from "./mock-session";

/** A new learner, signed in: on Plus, or a guest who never made an account. */
export async function signInLearner({ guest = false, plus = false } = {}) {
  const user = await userFixture();

  if (plus) {
    await subscriptionFixture({ referenceId: user.id });
  }

  if (guest) {
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));
    mockGuestSession(user.id);
  } else {
    mockSession(user.id);
  }

  return user;
}

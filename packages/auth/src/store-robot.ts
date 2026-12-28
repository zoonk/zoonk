import { db, eq, tables } from "@zoonk/db";
import { isAutomatedTestRequest } from "@zoonk/utils/automated-test";
import { type UserCreateAfterHook } from "./user-create-hooks";

/**
 * Google Play's pre-launch robots make a new account for each run, as a guest or with Google. Only
 * a new account is marked, since a learner or staff person can open theirs in an emulator or a
 * simulator, which sends the same header. A store's human reviewer on a phone of their own looks
 * like any learner.
 */
export const markStoreRobotAfterAuthCreate: UserCreateAfterHook = async (user, context) => {
  if (!isAutomatedTestRequest(context?.headers)) {
    return;
  }

  await db
    .update(tables.users)
    .set({ analyticsDisabled: true, storeReviewer: true })
    .where(eq(tables.users.id, user.id));
};

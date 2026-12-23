"use client";

import { endLearnerSession } from "./end-learner-session";

/** The auth client loads only now, so the menus that offer logging out don't ship it up front. */
export async function logout() {
  const auth = import("@zoonk/auth/client");

  await endLearnerSession(async () => {
    const { logout: authLogout } = await auth;
    await authLogout();
  });
}

/** Logs out and stays on the page, which says what's next. False when the account is still logged in. */
export async function leaveAccount(): Promise<boolean> {
  const auth = import("@zoonk/auth/client");
  let ended = false;

  await endLearnerSession(async () => {
    const { endSession } = await auth;
    ended = await endSession();
  });

  return ended;
}

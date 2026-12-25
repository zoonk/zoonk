"use client";

import { forgetRead } from "@/offline/kept-store";
import { announceAuthChange } from "@zoonk/learner-web/lib/auth/auth-change";
import { leaveAccount } from "@zoonk/learner-web/lib/logout";
import { safeAsync } from "@zoonk/utils/error";
import { sendLeaving, sendLeavingEverywhere } from "./enter/enter-requests";

/** What a lesson keeps in the browser until it's sent. The next child's tablet holds none of it. */
export function clearDevice(): void {
  for (const storage of ["localStorage", "sessionStorage"] as const) {
    try {
      globalThis[storage].clear();
    } catch {
      // A browser that blocks storage has nothing in it to clear.
    }
  }
}

/** A child's and a family's session is this app's own, and an adult's is Zoonk's. */
export type SessionKind = "adult" | "family" | "student";

/**
 * Ends the session and leaves its page for good, with nothing behind the back button. Only then does the device
 * forget: with no signal nobody was logged out. `isEverywhere` ends theirs on every other device first, while this
 * one can still say whose they are.
 */
export async function leaveDevice({
  isEverywhere,
  kind,
  next,
}: {
  isEverywhere: boolean;
  kind: SessionKind;
  next: string;
}): Promise<void> {
  if (isEverywhere && !(await sendLeavingEverywhere())) {
    throw new Error("The other sessions didn't end");
  }

  if (!(await (kind === "adult" ? leaveAccount() : sendLeaving()))) {
    throw new Error("The session didn't end");
  }

  if (kind !== "adult") {
    clearDevice();
  }

  await safeAsync(forgetRead);
  announceAuthChange();
  location.replace(next);
}

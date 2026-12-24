"use client";

import { forgetRead } from "@/offline/kept-store";
import { announceAuthChange } from "@zoonk/learner-web/lib/auth/auth-change";
import { leaveAccount } from "@zoonk/learner-web/lib/logout";
import { safeAsync } from "@zoonk/utils/error";
import { sendLeaving } from "./enter/enter-requests";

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
 * forget: with no signal nobody was logged out.
 */
export async function leaveDevice({
  kind,
  next,
}: {
  kind: SessionKind;
  next: string;
}): Promise<void> {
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

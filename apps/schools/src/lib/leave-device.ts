"use client";

import { forgetEverything } from "@/offline/kept-store";
import { announceAuthChange } from "@zoonk/learner-web/lib/auth/auth-change";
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

/** Ends the session and leaves its page for good, with nothing behind the back button. */
export async function leaveSchool(next: string): Promise<void> {
  if (!(await sendLeaving())) {
    throw new Error("The session didn't end");
  }

  clearDevice();
  await safeAsync(forgetEverything);
  announceAuthChange();
  location.replace(next);
}

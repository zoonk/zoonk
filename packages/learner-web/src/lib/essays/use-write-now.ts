"use client";

import { safeAsync } from "@zoonk/utils/error";
import { useRouter } from "../../i18n/navigation";
import { handOverWritingStart } from "./writing-start-handoff";

/** "Write" on a page: starts a written task the learner asked for and opens it. */
export function useWriteNow() {
  const router = useRouter();

  return async (input: { goalId: string; taskKey?: string }): Promise<boolean> => {
    // Every page has this at hand, and a page asks for a written task only when one is pressed.
    const { data: written } = await safeAsync(async () => {
      const { writeNowFromBrowser } = await import("./writing-requests");
      return writeNowFromBrowser(input);
    });

    if (written) {
      router.push(handOverWritingStart(written));
    }

    return Boolean(written);
  };
}

"use client";

import { type TestOutScope } from "@zoonk/core/learner/test-out/test-out-contract";
import { type TestOutStart } from "@zoonk/learn/chapter/chapter-screen";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { answerHere, openingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useCallback } from "react";
import { TEST_OUT_FROM_SESSION_PARAM, TEST_OUT_RUN_PARAM } from "./test-out-params";
import { openTestOutFromBrowser } from "./test-out-writing";

export function useStartTestOut() {
  const t = useExtracted();
  const router = useRouter();

  return useCallback(
    async ({
      fromSession = false,
      goalId,
      scope,
    }: {
      fromSession?: boolean;
      goalId: string;
      scope: TestOutScope;
    }): Promise<TestOutStart> => {
      const asked = await answerHere(openTestOutFromBrowser({ goalId, scope }), openingHere());

      if (typeof asked === "string") {
        return { status: asked === "left" ? "started" : "failed" };
      }

      const opened = asked.answer;

      if (opened.status === "refused") {
        return opened;
      }

      // An offer read before the plan changed: the learner stays where they were, and it goes.
      if (opened.status === "nothingToSkip") {
        showSuccessToast(
          t({
            description:
              "The learner opened a test to skip lessons, but their plan already skips all of them.",
            message: "Nothing to skip: your plan already skips these lessons.",
          }),
        );

        router.refresh();
        return opened;
      }

      if (opened.status !== "started") {
        return { status: "failed" };
      }

      const query = new URLSearchParams([
        ...(opened.generationId ? [[TEST_OUT_RUN_PARAM, opened.generationId]] : []),
        ...(fromSession ? [[TEST_OUT_FROM_SESSION_PARAM, "1"]] : []),
      ]).toString();

      const href = `/test-out/${opened.testOutId}` as const;
      router.push(query ? `${href}?${query}` : href);

      return { status: "started" };
    },
    [router, t],
  );
}

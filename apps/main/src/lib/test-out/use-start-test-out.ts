"use client";

import { useRouter } from "@/i18n/navigation";
import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { type TestOutScope } from "@zoonk/core/learner/test-out/test-out-contract";
import { type TestOutStart } from "@zoonk/learn/chapter/chapter-screen";
import { useCallback } from "react";
import { TEST_OUT_FROM_SESSION_PARAM, TEST_OUT_RUN_PARAM } from "./test-out-params";
import { openTestOutFromBrowser } from "./test-out-writing";

export function useStartTestOut() {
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
    [router],
  );
}

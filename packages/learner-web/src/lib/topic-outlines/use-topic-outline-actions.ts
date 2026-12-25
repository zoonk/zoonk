"use client";

import { type SkillOutline } from "@zoonk/core/lookahead/skill-outline-contract";
import { timedSlowDown } from "@zoonk/learn/_components/help-limit-notice";
import {
  type TopicOutlineActions,
  type TopicOutlineRequestOutcome,
} from "@zoonk/learn/topic-outline/topic-outline-actions";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString } from "@zoonk/utils/json";
import { useMemo } from "react";
import { useRouter } from "../../i18n/navigation";
import { getFromBrowser, postFromBrowser } from "../api/browser-api";
import { readRefusedLimit } from "../api/refused-limit";

function outlinePath({ goalId, skillId }: { goalId: string; skillId: string }) {
  return `/v1/goals/${encodeURIComponent(goalId)}/skills/${encodeURIComponent(skillId)}/outline` as const;
}

async function requestOutline({
  goalId,
  skillId,
}: {
  goalId: string;
  skillId: string;
}): Promise<TopicOutlineRequestOutcome> {
  const response = await postFromBrowser({
    path: `${outlinePath({ goalId, skillId })}/generations`,
  });

  if (!response) {
    return { status: "failed" };
  }

  const body: unknown = await response.json().catch(() => null);
  const limit = readRefusedLimit({ body, status: response.status });

  if (limit) {
    return { limit: timedSlowDown(limit), status: "refused" };
  }

  if (response.status === httpStatus.unprocessableEntity) {
    return { status: "unavailable" };
  }

  if (!response.ok) {
    return { status: "failed" };
  }

  return getString(body, "status") === "ready" ? { status: "ready" } : { status: "writing" };
}

async function readOutline({
  goalId,
  skillId,
}: {
  goalId: string;
  skillId: string;
}): Promise<SkillOutline | null> {
  const contract = safeAsync(() => import("@zoonk/core/lookahead/skill-outline-contract"));
  const response = await getFromBrowser(outlinePath({ goalId, skillId }));

  if (!response?.ok) {
    return null;
  }

  const body: unknown = await response.json().catch(() => null);
  const { data: schemas } = await contract;
  return schemas?.skillOutlineSchema.safeParse(body).data ?? null;
}

/** From the browser: a topic's first chapter takes about half a minute, which would hold up the page's Server Actions. */
export function useTopicOutlineActions(goalId: string): TopicOutlineActions {
  const router = useRouter();

  return useMemo(
    () => ({
      read: (skillId) => readOutline({ goalId, skillId }),
      refresh: () => router.refresh(),
      request: (skillId) => requestOutline({ goalId, skillId }),
    }),
    [goalId, router],
  );
}

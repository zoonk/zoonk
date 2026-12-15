"use client";

import { type SkillOutline } from "@zoonk/core/lookahead/skill-outline-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useEffect, useState, useTransition } from "react";
import { type OutlineLimit } from "../_components/help-limit-notice";
import { usePoll } from "../_utils/use-poll";
import { type TopicOutlineActions, type TopicOutlineRequestOutcome } from "./topic-outline-actions";

const POLL_MS = 4000;

export type TopicOutlineShown =
  | SkillOutline["status"]
  | "loading"
  | "refused"
  | "unavailable"
  | "unreachable";

type TopicOutlineFailure = { limit?: OutlineLimit; shown: TopicOutlineShown };

/**
 * Read once on opening (a GET, never AI), then again every few seconds while it's written after the
 * learner's tap.
 */
export function useTopicOutline({
  actions,
  onLanded,
  open,
  skillId,
}: {
  actions: TopicOutlineActions;
  onLanded: () => void;
  open: boolean;
  skillId: string;
}) {
  const [outline, setOutline] = useState<SkillOutline | null>(null);
  const [failure, setFailure] = useState<TopicOutlineFailure | null>(null);
  const [isPending, startTransition] = useTransition();
  const status = outline?.status ?? null;

  useEffect(() => {
    if (!open || outline || failure) {
      return;
    }

    let current = true;

    void actions.read(skillId).then((read) => {
      if (current) {
        setOutline(read);
        setFailure(read ? null : { shown: "unreachable" });
      }
    });

    return () => {
      current = false;
    };
  }, [actions, failure, open, outline, skillId]);

  const poll = usePoll({
    active: open && status === "writing",
    intervalMs: POLL_MS,
    key: skillId,
    onPoll: async () => {
      const read = await actions.read(skillId);

      if (!read) {
        throw new Error("The topic's lesson plan couldn't be read.");
      }

      if (read.status !== "writing") {
        setOutline(read);
        onLanded();
      }
    },
  });

  const request = () =>
    startTransition(async () => {
      const outcome = await untilNavigation(actions.request(skillId)).catch(
        (): TopicOutlineRequestOutcome => ({ status: "failed" }),
      );

      if (outcome === LEFT) {
        return;
      }

      if (outcome.status === "refused") {
        setFailure({ limit: outcome.limit, shown: "refused" });
        return;
      }

      if (outcome.status === "failed" || outcome.status === "unavailable") {
        setFailure({ shown: outcome.status === "failed" ? "unreachable" : "unavailable" });
        return;
      }

      setFailure(null);

      if (outcome.status === "writing") {
        setOutline({ chapters: [], status: "writing" });
        return;
      }

      const read = await untilNavigation(actions.read(skillId)).catch(() => null);

      if (read === LEFT) {
        return;
      }

      setOutline(read);
      setFailure(read ? null : { shown: "unreachable" });
      onLanded();
    });

  const isStuck = poll.status === "failed" || poll.status === "timedOut";

  const shown: TopicOutlineShown = isStuck
    ? "unreachable"
    : (failure?.shown ?? status ?? "loading");

  function retry() {
    if (isStuck) {
      poll.restart();
    } else if (outline) {
      request();
    } else {
      setFailure(null);
    }
  }

  return {
    chapters: outline?.chapters ?? [],
    isPending,
    limit: failure?.limit ?? null,
    request,
    retry,
    shown,
  };
}

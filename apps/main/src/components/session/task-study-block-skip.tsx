"use client";

import { type StudyBlockSkip } from "@/lib/session/study-block-skip";
import { useSetStudyBlockSkipped } from "@/lib/session/use-study-block-skip";
import {
  type SkipNoun,
  StudyBlockSkipContext,
  getSkipNoun,
  getSkipNounOfKind,
} from "@zoonk/learn/session/study-block-skip-menu";
import { type ReactNode } from "react";

/**
 * The skip names the task from its kind, or from `block` when the page holds the whole block, or as
 * `noun` says when the page knows what the task is, such as a challenge that is a call.
 */
export function TaskStudyBlockSkip({
  block,
  children,
  noun,
  offer,
}: {
  block?: Parameters<typeof getSkipNoun>[0];
  children: ReactNode;
  noun?: SkipNoun;
  offer?: StudyBlockSkip | null;
}) {
  const setSkipped = useSetStudyBlockSkipped("task");

  return (
    <StudyBlockSkipContext
      value={
        offer?.skip === "offer"
          ? {
              noun: noun ?? (block ? getSkipNoun(block) : getSkipNounOfKind(offer.kind)),
              skip: (before) => setSkipped(offer, before),
            }
          : null
      }
    >
      {children}
    </StudyBlockSkipContext>
  );
}

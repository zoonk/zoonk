"use client";

import { type StudyBlockSkip } from "@/lib/session/study-block-skip";
import { useSetStudyBlockSkipped } from "@/lib/session/use-study-block-skip";
import { StudyBlockSkipContext } from "@zoonk/learn/session/study-block-skip-menu";
import { type ReactNode } from "react";

export function TaskStudyBlockSkip({
  children,
  offer,
}: {
  children: ReactNode;
  offer?: StudyBlockSkip | null;
}) {
  const setSkipped = useSetStudyBlockSkipped("task");

  return (
    <StudyBlockSkipContext
      value={offer?.skip === "offer" ? (before) => setSkipped(offer, before) : null}
    >
      {children}
    </StudyBlockSkipContext>
  );
}

"use client";

import { useState } from "react";
import { type StartAttachment } from "../onboarding/entry/material-goal";
import { settleReads, useFollowReading } from "../onboarding/entry/use-follow-reading";
import {
  type AttachOutcome,
  type AttachedSource,
  type GoalAttachActions,
} from "../onboarding/onboarding-actions";

export type ToolMaterial = ReturnType<typeof useToolMaterial>;

type OverBound = Extract<AttachOutcome, { status: "overBound" }>;

/**
 * What the learner attached to a tool's box: added as it's picked (a file is read while they type)
 * and followed until each read settles, so an unreadable photo shows before they send it. A guest's
 * file past their bounds stays as a chip that says why, and is never sent.
 */
export function useToolMaterial(read: GoalAttachActions["readStatus"]) {
  const [attached, setAttached] = useState<StartAttachment[]>([]);
  const [open, setOpen] = useState(false);

  useFollowReading({
    onSettled: (settled) => setAttached((current) => settleReads({ settled, sources: current })),
    read,
    sources: attached,
  });

  return {
    add: (source: AttachedSource) => {
      setAttached((current) => [...current.filter((item) => item.id !== source.id), source]);
      setOpen(false);
    },
    attached,
    /** Sent ids the server can't read anymore stay as chips that say so, to remove and add again. */
    markMissing: (sourceIds: readonly string[]) =>
      setAttached((current) =>
        current.map((item) => (sourceIds.includes(item.id) ? { ...item, missing: true } : item)),
      ),
    open,
    refuse: ({ bound, title }: OverBound) => {
      const id = `over-bound-${crypto.randomUUID()}`;
      const refused: StartAttachment = { id, overBound: bound, readStatus: "readable", title };
      setAttached((current) => [...current, refused]);
      setOpen(false);
    },
    remove: (id: string) => setAttached((current) => current.filter((item) => item.id !== id)),
    setOpen,
    sourceIds: attached.filter((item) => !item.missing && !item.overBound).map((item) => item.id),
  };
}

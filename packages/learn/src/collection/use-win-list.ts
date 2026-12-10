"use client";

import { type MilestoneWinsPage } from "@zoonk/core/milestones/collection-contract";
import { safeAsync } from "@zoonk/utils/error";
import { useState } from "react";
import { type ChallengeWinList } from "./trophy-sheet";

/** The first page as the page read it, then each earlier page as the learner asks for it. */
export function useWinList({
  first,
  read,
}: {
  first: MilestoneWinsPage;
  /** Null when the page couldn't be read. */
  read: (cursor: string) => Promise<MilestoneWinsPage | null>;
}): ChallengeWinList {
  const [earlier, setEarlier] = useState<MilestoneWinsPage | null>(null);
  const [request, setRequest] = useState<"busy" | "failed" | "idle">("idle");
  const cursor = earlier ? earlier.nextCursor : first.nextCursor;

  const show = async (from: string) => {
    setRequest("busy");
    const { data: page } = await safeAsync(() => read(from));

    if (page) {
      setEarlier((current) => ({
        nextCursor: page.nextCursor,
        wins: [...(current?.wins ?? []), ...page.wins],
      }));
    }

    setRequest(page ? "idle" : "failed");
  };

  return {
    more: cursor
      ? { busy: request === "busy", failed: request === "failed", show: () => void show(cursor) }
      : null,
    wins: [...first.wins, ...(earlier?.wins ?? [])],
  };
}

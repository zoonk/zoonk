"use client";

import { type MindMapAllowanceStop } from "@zoonk/core/mind-maps/mind-map-contract";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { useEffect, useEffectEvent, useOptimistic, useRef, useState, useTransition } from "react";
import { type MindMapLimit, useLiveLimit } from "../_components/help-limit-notice";
import { usePoll } from "../_utils/use-poll";
import { useReadOrder } from "../_utils/use-read-order";
import { useRereadServed, useServedState } from "../_utils/use-served-state";
import { useKeptRows } from "../saves/use-kept-rows";
import {
  type MindMapsPage,
  type MindMapsPageChapter,
  toMindMapsPage,
  toPageStop,
} from "./_utils/mind-maps-page";
import { type MindMapLibraryActions, type MindMapRequestOutcome } from "./mind-map-actions";
import { type SavedMapTarget, toSavedMapKey, useMindMapSaves } from "./use-mind-map-saves";

const DRAWING_POLL_MS = 5000;
const WRITING_POLL_MS = 15_000;

/**
 * What only this device knows: the server keeps no refusal, and can't say it wasn't reached. A read
 * of the list that starts after `failedAt` and comes through clears it, as on iOS and Android.
 */
type RowNote = { failedAt: number; limit?: MindMapLimit; shown: "refused" | "unreachable" };

type Bulk = { status: "idle" | "sending" } | { failedAt: number; status: "unreachable" };

function withStatus({
  chapterIds,
  page,
  status,
}: {
  chapterIds: readonly string[];
  page: MindMapsPage;
  status: MindMapsPageChapter["status"];
}): MindMapsPage {
  return {
    ...page,
    chapters: page.chapters.map((chapter) =>
      chapterIds.includes(chapter.chapterId) ? { ...chapter, status } : chapter,
    ),
  };
}

function withChapterSaved({
  page,
  saved,
  target,
}: {
  page: MindMapsPage;
  saved: boolean;
  target: SavedMapTarget;
}): MindMapsPage {
  return {
    ...page,
    chapters: page.chapters.map((chapter) =>
      target.kind === "chapter" && chapter.chapterId === target.targetId
        ? { ...chapter, saved }
        : chapter,
    ),
  };
}

/**
 * The clock asks the list again once, when the offer's day comes during the visit; that read lifts
 * the gate. A day already past when the page gets it arms nothing: the offer still gates, and the
 * page's next read decides.
 */
function useReadWhenOfferOpens(stop: MindMapAllowanceStop | null, read: () => void) {
  const live = useLiveLimit(stop);
  const passed = stop !== null && live === null;
  const opensAt = stop?.availableAt ?? null;
  const armed = useRef<string | null>(null);
  const readOnce = useEffectEvent(read);

  useEffect(() => {
    armed.current = opensAt !== null && Date.parse(opensAt) > Date.now() ? opensAt : null;
  }, [opensAt]);

  useEffect(() => {
    if (passed && armed.current !== null && armed.current === opensAt) {
      armed.current = null;
      readOnce();
    }
  }, [passed, opensAt]);
}

/**
 * The Mind maps page's state: what the server sent, kept current by one read of the list while
 * any map is on its way, with the learner's own taps (create one, create all, remove a save).
 */
export function useMindMapsLibrary({
  actions,
  served,
}: {
  actions: MindMapLibraryActions;
  served: MindMapsPage;
}) {
  const [page, setPage] = useServedState(served);
  const [notes, setNotes] = useState<ReadonlyMap<string, RowNote>>(new Map());
  const [sending, setSending] = useState<ReadonlySet<string>>(new Set());
  const [bulk, setBulk] = useState<Bulk>({ status: "idle" });
  const [rereading, startReread] = useTransition();
  // The page keeps no refusal: the list's offer is its one gate, and a refusal shows only while it is read again.
  const [refusal, showRefusal] = useOptimistic<MindMapAllowanceStop | null>(null);
  const order = useReadOrder();

  const note = (chapterId: string, next: Omit<RowNote, "failedAt"> | null) => {
    const failedAt = order.now();

    setNotes((current) => {
      const others = [...current].filter(([id]) => id !== chapterId);
      return new Map(next ? [...others, [chapterId, { ...next, failedAt }]] : others);
    });
  };

  const saves = useMindMapSaves({
    onSaved: (target, saved) => {
      order.supersedeReads();
      setPage((current) => withChapterSaved({ page: current, saved, target }));
    },
    save: actions.save,
  });

  // A save that can no longer open has no bookmark to tap again, so its Remove takes it away.
  const savedRows = useKeptRows({
    isKept: (entry) => entry.available && saves.isTouched(entry),
    isSaved: (entry) => saves.isSaved({ saved: true, target: entry }),
    keyOf: toSavedMapKey,
    rows: page.saved,
  });

  const stillSaved = savedRows.filter((entry) => saves.isSaved({ saved: true, target: entry }));

  const refresh = async () => {
    const read = order.startRead();
    const listed = await untilNavigation(actions.list());

    if (listed === LEFT) {
      return;
    }

    if (!listed) {
      throw new Error("The mind maps couldn't be read.");
    }

    setNotes((current) => {
      const kept = [...current].filter(([, entry]) => entry.failedAt >= read.started);
      return kept.length === current.size ? current : new Map(kept);
    });

    setBulk((current) =>
      current.status === "unreachable" && current.failedAt < read.started
        ? { status: "idle" }
        : current,
    );

    if (read.isLatest()) {
      setPage(toMindMapsPage(listed));
    } else if (read.isLastRead()) {
      await refresh();
    }
  };

  /** A refusal every chapter would get: it shows, and Create waits, until the list is read again. */
  const rereadAfter = (stop: MindMapAllowanceStop) =>
    startReread(async () => {
      showRefusal(stop);
      await refresh().catch(() => null);
    });

  useRereadServed(served, () => void refresh().catch(() => null));

  const offerStop = page.createOffer.stop;
  useReadWhenOfferOpens(offerStop, () => void refresh().catch(() => null));

  const isDrawing = page.chapters.some((chapter) => chapter.status === "drawing");
  const isWriting = page.chapters.some((chapter) => chapter.status === "writingLessons");

  const poll = usePoll({
    active: isDrawing || isWriting,
    intervalMs: isDrawing ? DRAWING_POLL_MS : WRITING_POLL_MS,
    key: isDrawing ? "drawing" : "writing",
    onPoll: refresh,
    startNow: false,
    // The server turns a run that stops reporting into `failed`; writing lessons can outlast any limit here.
    timeoutMs: Number.POSITIVE_INFINITY,
  });

  const settle = async (chapterId: string, outcome: MindMapRequestOutcome) => {
    if (outcome.status === "refused") {
      const stop = toPageStop(outcome.limit);

      if (stop) {
        rereadAfter(stop);
      } else {
        note(chapterId, { limit: outcome.limit, shown: "refused" });
      }

      return;
    }

    if (outcome.status === "failed") {
      note(chapterId, { shown: "unreachable" });
      return;
    }

    const { status } = outcome;

    if (status === "drawing" || status === "writingLessons") {
      setPage((current) => withStatus({ chapterIds: [chapterId], page: current, status }));
      // The create offer still counts this chapter until the list is read again.
      void refresh().catch(() => null);
      return;
    }

    await refresh().catch(() => note(chapterId, { shown: "unreachable" }));
  };

  const create = async (chapterId: string) => {
    setSending((current) => new Set(current).add(chapterId));
    note(chapterId, null);

    const outcome = await actions
      .request(chapterId)
      .catch((): MindMapRequestOutcome => ({ status: "failed" }));

    await settle(chapterId, outcome);
    setSending((current) => new Set([...current].filter((id) => id !== chapterId)));
  };

  const createAll = async () => {
    setBulk({ status: "sending" });
    const started = await actions.requestAll().catch(() => null);

    if (!started) {
      setBulk({ failedAt: order.now(), status: "unreachable" });
      return;
    }

    setPage((current) =>
      withStatus({ chapterIds: started.accepted, page: current, status: "drawing" }),
    );

    setBulk({ status: "idle" });

    if (started.accepted.length === 0 && started.stop) {
      rereadAfter(started.stop);
      return;
    }

    await refresh().catch(() => null);
  };

  return {
    bulk: { ...bulk, createAll: () => void createAll() },
    follower: { isStuck: poll.status === "failed", retry: poll.restart },
    page,
    refusal,
    rereading,
    row: (chapter: MindMapsPageChapter) => {
      const local = notes.get(chapter.chapterId);
      const start = () => void create(chapter.chapterId);

      return {
        // A failed map's row offers its own free retry, whatever stops a new map.
        create: offerStop === null && !rereading ? start : undefined,
        isPending: sending.has(chapter.chapterId),
        limit: local?.limit ?? null,
        retry: start,
        shown: local?.shown ?? chapter.status,
      };
    },
    saved: {
      /** What the deck of saved maps holds: none the learner removed here, none that can't open. */
      deck: stillSaved.filter((entry) => entry.available).length,
      listed: stillSaved.length,
      rows: savedRows,
    },
    saves,
  };
}

export type MindMapsLibrary = ReturnType<typeof useMindMapsLibrary>;

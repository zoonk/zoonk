"use client";

import { usePageProgress } from "@/lib/use-page-progress";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { Fragment, useState } from "react";
import { Arrives } from "./arrives";

const CHECK_MS = 5000;
/** What isn't written by now isn't coming. */
const ARRIVES_WITHIN_MS = 600_000;

/** Where the first courses land for someone who opened the page before it had any. */
const ROOM = "room";

type Part = { content: React.ReactNode; id: string };

/** The first of them takes the room it was awaited in; the others go after what's shown. */
function withAdded(order: readonly string[], [first, ...others]: readonly string[]): string[] {
  return first && order.includes(ROOM)
    ? [...order.map((id) => (id === ROOM ? first : id)), ...others]
    : [...order, ...(first ? [first] : []), ...others];
}

/**
 * A company's courses arrive a group at a time, over a minute or more. Someone already here finds
 * each new part after what the page has, so nothing they're about to press moves; whoever opens it
 * next finds every part in its place.
 */
export function ArrivingParts({
  arriving,
  parts,
  progress,
  room,
  since,
}: {
  /** Part of what the page will have isn't there yet. */
  arriving: boolean;
  parts: readonly Part[];
  progress: string;
  /** What holds the first courses' place while there are none. */
  room?: React.ReactNode;
  /** When the writing began. */
  since: string | null;
}) {
  const openedArriving = useFirstValue(arriving);
  const openedWith = useFirstValue([ROOM, ...parts.map(({ id }) => id)]);
  const [order, setOrder] = useState(() => [...(room ? [ROOM] : []), ...parts.map(({ id }) => id)]);
  const added = parts.map(({ id }) => id).filter((id) => !order.includes(id));

  if (added.length > 0) {
    setOrder(withAdded(order, added));
  }

  const wait = usePageProgress({
    active: arriving && since !== null,
    intervalMs: CHECK_MS,
    progress,
    since: since ?? undefined,
    timeoutMs: ARRIVES_WITHIN_MS,
  });

  const held = wait.status === "polling" && room ? [{ content: room, id: ROOM }] : [];

  const shown = openedArriving
    ? order.flatMap((id) => [...held, ...parts].find((part) => part.id === id) ?? [])
    : parts;

  return shown.map(({ content, id }) =>
    openedWith.includes(id) ? (
      <Fragment key={id}>{content}</Fragment>
    ) : (
      <Arrives key={id}>{content}</Arrives>
    ),
  );
}

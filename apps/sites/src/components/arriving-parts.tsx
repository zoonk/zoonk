"use client";

import { usePageProgress } from "@/lib/use-page-progress";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { Fragment, useState } from "react";

const CHECK_MS = 5000;
/** What isn't written by now isn't coming. */
const ARRIVES_WITHIN_MS = 600_000;

/** Keeps what someone opened the page with, however much more there is to say in its place since. */
export function KeepFirst({
  arriving,
  children,
}: {
  arriving: boolean;
  children: React.ReactNode;
}) {
  const first = useFirstValue(arriving ? { children } : null);
  return first ? first.children : children;
}

type Part = { content: React.ReactNode; id: string };

/**
 * A company's courses arrive a group at a time, over a minute or more. Someone already here finds
 * each new part after what the page has, so nothing they're about to press moves; whoever opens it
 * next finds every part in its place.
 */
export function ArrivingParts({
  arriving,
  parts,
  progress,
  since,
}: {
  /** Part of what the page will have isn't there yet. */
  arriving: boolean;
  parts: readonly Part[];
  progress: string;
  /** When the writing began. */
  since: string | null;
}) {
  const openedArriving = useFirstValue(arriving);
  const [order, setOrder] = useState(() => parts.map(({ id }) => id));
  const added = parts.map(({ id }) => id).filter((id) => !order.includes(id));

  if (added.length > 0) {
    setOrder([...order, ...added]);
  }

  usePageProgress({
    active: arriving && since !== null,
    intervalMs: CHECK_MS,
    progress,
    since: since ?? undefined,
    timeoutMs: ARRIVES_WITHIN_MS,
  });

  const shown = openedArriving
    ? order.flatMap((id) => parts.find((part) => part.id === id) ?? [])
    : parts;

  return shown.map(({ content, id }) => <Fragment key={id}>{content}</Fragment>);
}

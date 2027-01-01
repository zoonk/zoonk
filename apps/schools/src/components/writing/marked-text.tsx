"use client";

import { type Span } from "@zoonk/core/schools/writing/writing-points";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useRef } from "react";

/** `pointed` is the one passage a teacher judges now. The rest are what they made of it. */
type Tone = "next" | "pointed" | "said" | "works";

export type Mark = { id: string; label: string; span: Span; tone: Tone };

type Piece = { end: number; mark: Mark | null; start: number };

const WORKS_FROM = 3;

const TONES: Record<Tone, string> = {
  next: "bg-warning/25",
  pointed: "bg-success/15",
  said: "bg-muted",
  works: "bg-success/15",
};

/** What a teacher made of a passage: it works, it's where to look again, or they only wrote about it. */
export function getTone(level: number | null): Tone {
  if (level === null) {
    return "said";
  }

  return level >= WORKS_FROM ? "works" : "next";
}

/** Cuts a text where a passage begins or ends. Where two meet, the open one shows. */
function cutText({
  marks,
  openId,
  text,
}: {
  marks: readonly Mark[];
  openId: string | null;
  text: string;
}) {
  const inOrder = marks.toSorted((a, b) => Number(b.id === openId) - Number(a.id === openId));

  const cuts = [
    ...new Set([0, text.length, ...marks.flatMap(({ span }) => [span.start, span.end])]),
  ]
    .filter((cut) => cut <= text.length)
    .toSorted((a, b) => a - b);

  const pieces = cuts.slice(0, -1).map((start, index): Piece => {
    const end = cuts[index + 1] ?? text.length;
    const mark = inOrder.find(({ span }) => span.start <= start && end <= span.end) ?? null;
    return { end, mark, start };
  });

  // One passage is one shape, even where another begins inside it.
  return pieces.reduce<Piece[]>((joined, piece) => {
    const last = joined.at(-1);

    if (last?.mark && last.mark.id === piece.mark?.id) {
      last.end = piece.end;
    } else {
      joined.push(piece);
    }

    return joined;
  }, []);
}

/** Where a selection is in the text, from the pieces it starts and ends in. */
function readSelection(root: HTMLElement): Span | null {
  const selection = globalThis.getSelection();
  const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

  if (!range || range.collapsed || !root.contains(range.commonAncestorContainer)) {
    return null;
  }

  const toOffset = (node: Node, offset: number): number | null => {
    const piece = (node instanceof Element ? node : node.parentElement)?.closest("[data-start]");
    const start = piece instanceof HTMLElement ? Number(piece.dataset.start) : 0;

    return piece && root.contains(piece) && node.nodeType === Node.TEXT_NODE
      ? start + offset
      : null;
  };

  const start = toOffset(range.startContainer, range.startOffset);
  const end = toOffset(range.endContainer, range.endOffset);
  return start !== null && end !== null && start < end ? { end, start } : null;
}

/** A passage runs over lines, which a real button can't, so it takes a button's part and keys. */
function pressable(onPress: () => void): React.ComponentProps<"mark"> {
  return {
    onClick: onPress,
    onKeyDown: (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onPress();
      }
    },
    role: "button",
    tabIndex: 0,
  };
}

const NOTHING: readonly Span[] = [];

/** What changed since the version before, which a passage's own color can lie over. */
export const CHANGED_CLASS = "decoration-success underline decoration-2 underline-offset-[6px]";

/** Part of a text, with what changed in it underlined. */
function Words({
  changed,
  end,
  start,
  text,
}: Pick<Piece, "end" | "start"> & { changed: readonly Span[]; text: string }) {
  const t = useExtracted();

  const cuts = [...new Set([start, end, ...changed.flatMap((span) => [span.start, span.end])])]
    .filter((cut) => cut >= start && cut <= end)
    .toSorted((a, b) => a - b);

  return cuts.slice(0, -1).map((from, index) => {
    const to = cuts[index + 1] ?? end;
    const isChanged = changed.some((span) => span.start <= from && to <= span.end);

    return (
      <span className={cn(isChanged && CHANGED_CLASS)} data-start={from} key={from}>
        {text.slice(from, to)}
        {isChanged && (
          <span className="sr-only">
            {` (${t({
              description:
                "[text] What a student's text says that its version before didn't, or said another way.",
              message: "Changed",
            })})`}
          </span>
        )}
      </span>
    );
  });
}

/**
 * A student's words with the passages someone pointed at. Blue does what was asked, amber is where to look
 * again, and pressing one opens its point, so color never says it alone.
 */
export function MarkedText({
  changed = NOTHING,
  marks,
  onOpen,
  onSelect,
  openId,
  text,
}: {
  /** What changed since the version before. */
  changed?: readonly Span[];
  marks: readonly Mark[];
  onOpen?: (id: string) => void;
  /** Words picked in the text while a point is open. */
  onSelect?: (span: Span) => void;
  openId: string | null;
  text: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const pick = useEffectEvent(() => {
    const span = onSelect && ref.current && readSelection(ref.current);

    if (span) {
      onSelect(span);
      globalThis.getSelection()?.removeAllRanges();
    }
  });

  // Selecting is the browser's own. This only reads what was picked once the finger or the mouse lets go.
  useEffect(() => {
    const read = () => pick();
    document.addEventListener("pointerup", read);
    return () => document.removeEventListener("pointerup", read);
  }, []);

  return (
    <div className="max-w-column text-lg leading-9 wrap-anywhere whitespace-pre-line" ref={ref}>
      {cutText({ marks, openId, text }).map(({ end, mark, start }) => {
        const words = <Words changed={changed} end={end} key={start} start={start} text={text} />;

        if (!mark) {
          return words;
        }

        return (
          <mark
            className={cn(
              "text-foreground focus-visible:ring-ring/50 cursor-pointer rounded-md box-decoration-clone px-0.5 py-1 transition-shadow outline-none focus-visible:ring-[3px]",
              TONES[mark.tone],
              mark.id === openId && "ring-foreground/70 ring-2",
              !onOpen && "cursor-auto",
            )}
            data-mark={mark.id}
            data-start={start}
            key={start}
            {...(onOpen && pressable(() => onOpen(mark.id)))}
          >
            {words}
            <span className="sr-only">{` (${mark.label})`}</span>
          </mark>
        );
      })}
    </div>
  );
}

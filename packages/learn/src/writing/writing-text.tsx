"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { diffCorrection } from "./diff-correction";

type Mark = { error: number | null; ignored: boolean; step: boolean };

type Piece = Mark & { end: number; start: number };

type Span = { end: number; start: number };

/** The words a correction changes, where they are in the text; its whole passage when it only adds. */
function findWrongWords(error: WritingResult["errors"][number]): Span[] {
  const words = diffCorrection(error)
    .filter(({ kind }) => kind !== "right")
    .flatMap(({ kind, text }) =>
      text
        .split(/\s+/u)
        .filter(Boolean)
        .map((word) => ({ isWrong: kind === "wrong", word })),
    );

  const spans: Span[] = [];
  let from = 0;

  // Every word of the passage in order, so a short one is never found inside another.
  for (const { isWrong, word } of words) {
    const start = error.quote.indexOf(word, from);
    from = start + word.length;

    if (isWrong) {
      spans.push({ end: error.start + from, start: error.start + start });
    }
  }

  return spans.length > 0 ? spans : [{ end: error.start + error.quote.length, start: error.start }];
}

/** Offsets are UTF-16 code units into the saved text, as the grade's `start` and `ignoredFrom`. */
function cutText({ grade, text }: { grade: WritingResult; text: string }): Piece[] {
  const stepQuote = grade.nextStep?.quote;
  const stepStart = stepQuote ? text.indexOf(stepQuote) : -1;

  const ignoredFrom = Math.min(grade.ignoredFrom ?? text.length, text.length);

  const cuts = new Set([0, text.length, ignoredFrom]);

  const wrong = grade.errors.flatMap((error) => findWrongWords(error));

  wrong.forEach(({ end, start }) => {
    cuts.add(start);
    cuts.add(Math.min(text.length, end));
  });

  if (stepQuote && stepStart >= 0) {
    cuts.add(stepStart);
    cuts.add(stepStart + stepQuote.length);
  }

  const points = [...cuts].filter((cut) => cut <= text.length).toSorted((a, b) => a - b);

  return points.slice(0, -1).map((start, index) => {
    const end = points[index + 1] ?? text.length;

    const error = wrong.findIndex((span) => start >= span.start && start < span.end);

    return {
      end,
      error: error === -1 ? null : error,
      ignored: start >= ignoredFrom,
      start,
      step:
        stepQuote !== undefined &&
        stepQuote !== null &&
        stepStart >= 0 &&
        start >= stepStart &&
        start < stepStart + stepQuote.length,
    };
  });
}

function isErrorEnd(pieces: Piece[], index: number): boolean {
  const piece = pieces[index];
  return piece !== undefined && piece.error !== null && pieces[index + 1]?.error !== piece.error;
}

/** The learner's text as sent, with what the result talks about underlined and what graders wouldn't read set apart. */
export function WritingMarkedText({
  grade,
  lines,
  text,
}: {
  grade: WritingResult;
  lines: number | null;
  text: string;
}) {
  const t = useExtracted();
  const pieces = cutText({ grade, text });

  return (
    <p
      className="text-reading leading-relaxed wrap-break-word whitespace-pre-wrap"
      data-slot="writing-text"
    >
      {pieces.map((piece, index) => {
        const content = text.slice(piece.start, piece.end);
        const startsIgnored = piece.ignored && !pieces[index - 1]?.ignored;

        return (
          <span key={piece.start}>
            {startsIgnored && (
              <span className="text-warning-text my-2 block font-mono text-xs" role="note">
                {lines
                  ? t("Past line {lines}: graders stop reading here", { lines: String(lines) })
                  : t("Past the limit: graders stop reading here")}
              </span>
            )}
            <span
              className={cn(
                piece.step &&
                  "decoration-warning underline decoration-wavy decoration-1 underline-offset-4",
                piece.error !== null &&
                  "decoration-foreground/60 underline decoration-solid decoration-2 underline-offset-4",
                piece.ignored && "text-muted-foreground line-through decoration-1",
              )}
            >
              {content}
            </span>
            {isErrorEnd(pieces, index) && <span className="sr-only">{t(", language error")}</span>}
          </span>
        );
      })}
    </p>
  );
}

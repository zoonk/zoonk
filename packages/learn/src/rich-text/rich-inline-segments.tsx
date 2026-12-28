import { useMathMarkup } from "#math-renderer";
import { keepSpacedMarks, splitMarkAtStart } from "@zoonk/utils/spaced-marks";
import { Suspense } from "react";
import { InlineCode, isBoxedInlineCode } from "../code/code-listing";
import { DisplayMath, InlineMath } from "./display-math";
import { speakMath } from "./math-speech";
import { MathMarkupView } from "./spoken-math";
import { useMathWords } from "./use-spoken-text";

export type RichInlineSegment = (
  | { kind: "bold"; text: string }
  | { kind: "code"; text: string }
  | { kind: "displayMath"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "math"; text: string }
  | { kind: "text"; text: string }
) & { marked?: boolean };

type MathSegment = Extract<RichInlineSegment, { kind: "displayMath" | "math" }>;

function MathSource({ segment }: { segment: MathSegment }) {
  const words = useMathWords();

  return (
    <span>
      <span aria-hidden="true">{segment.text}</span>
      <span className="sr-only">{speakMath({ latex: segment.text, words })}</span>
    </span>
  );
}

function MathView({ segment }: { segment: MathSegment }) {
  const words = useMathWords();
  const markup = useMathMarkup({ displayMode: segment.kind === "displayMath", text: segment.text });

  if (markup === null) {
    return <MathSource segment={segment} />;
  }

  return <MathMarkupView markup={markup} words={speakMath({ latex: segment.text, words })} />;
}

function RichInlineSegmentView({ segment }: { segment: RichInlineSegment }) {
  if (segment.kind === "bold") {
    return <strong>{segment.text}</strong>;
  }

  if (segment.kind === "italic") {
    return <em>{segment.text}</em>;
  }

  if (segment.kind === "code") {
    return <InlineCode>{segment.text}</InlineCode>;
  }

  if (segment.kind === "math" || segment.kind === "displayMath") {
    // Its own boundary, so hydration keeps the server's drawing while KaTeX loads.
    const formula = (
      <Suspense fallback={<MathSource segment={segment} />}>
        <MathView segment={segment} />
      </Suspense>
    );

    return segment.kind === "displayMath" ? (
      <DisplayMath>{formula}</DisplayMath>
    ) : (
      <InlineMath>{formula}</InlineMath>
    );
  }

  return <span>{segment.text}</span>;
}

type SegmentRun = { marked: boolean; segments: RichInlineSegment[]; start: number };

function toRuns(segments: RichInlineSegment[]): SegmentRun[] {
  const runs: SegmentRun[] = [];

  for (const [index, segment] of segments.entries()) {
    const marked = segment.marked === true;
    const last = runs.at(-1);

    if (last?.marked === marked) {
      last.segments.push(segment);
    } else {
      runs.push({ marked, segments: [segment], start: index });
    }
  }

  return runs;
}

function isProse({ kind }: RichInlineSegment): boolean {
  return kind === "bold" || kind === "italic" || kind === "text";
}

function isBox({ kind, text }: RichInlineSegment): boolean {
  return kind === "math" || (kind === "code" && isBoxedInlineCode(text));
}

/** A space right after a formula on its own line would show as an indent once it can't collapse. */
function keepSegmentMarks(segments: RichInlineSegment[]): RichInlineSegment[] {
  return segments.map((segment, index) => {
    if (!isProse(segment)) {
      return segment;
    }

    const startsLine = segments[index - 1]?.kind === "displayMath";

    return {
      ...segment,
      text: keepSpacedMarks(startsLine ? segment.text.trimStart() : segment.text),
    };
  });
}

function SegmentViews({ segments, start }: { segments: RichInlineSegment[]; start: number }) {
  const kept = keepSegmentMarks(segments);

  return kept.map((segment, index) => {
    const key = `${segment.kind}-${start + index}`;
    const next = kept[index + 1];

    if (isBox(segment) && next && isProse(next)) {
      const { mark } = splitMarkAtStart(next.text);

      if (mark) {
        return (
          <span className="inline-flex max-w-full items-baseline" key={key}>
            <RichInlineSegmentView segment={segment} />
            {mark}
          </span>
        );
      }
    }

    const previous = kept[index - 1];

    const text =
      previous && isBox(previous) && isProse(segment)
        ? splitMarkAtStart(segment.text).rest
        : segment.text;

    return <RichInlineSegmentView key={key} segment={{ ...segment, text }} />;
  });
}

export type RichMarkStyle = "highlight" | "underline";

function MarkedRun({
  children,
  markStyle,
}: {
  children: React.ReactNode;
  markStyle: RichMarkStyle;
}) {
  if (markStyle === "underline") {
    return (
      <span className="hand-underline" data-slot="underline">
        {children}
      </span>
    );
  }

  return (
    <mark className="bg-warning/15 text-foreground rounded-meter box-decoration-clone">
      {children}
    </mark>
  );
}

/** One element, so a flex parent wraps the text as one line instead of laying out each styled word. */
export function RichInlineSegments({
  markStyle = "highlight",
  segments,
}: {
  markStyle?: RichMarkStyle;
  segments: RichInlineSegment[];
}) {
  return (
    <span>
      {toRuns(segments).map((run) =>
        run.marked ? (
          <MarkedRun key={`mark-${run.start}`} markStyle={markStyle}>
            <SegmentViews segments={run.segments} start={run.start} />
          </MarkedRun>
        ) : (
          <SegmentViews key={`run-${run.start}`} segments={run.segments} start={run.start} />
        ),
      )}
    </span>
  );
}

"use client";

import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { type MockScoreNotes } from "@zoonk/core/exams/mocks/mock-view-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { useExtracted } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { StepRow, StepRows } from "../_components/step-card";
import { useFormatRange } from "../_utils/range";
import { useExamQuestionCount } from "../exam/use-exam-question-count";
import { FoldRow, focusRevealedRow } from "../today/today-fold-row";
import { BandScale } from "./band-scale";
import { useMockNumber } from "./mock-labels";
import { ResultSection } from "./mock-result-section";

type MockResult = NonNullable<MockView["result"]>;

type Topic = MockResult["topics"][number];
type Area = MockResult["areas"][number];

function byShare(first: Topic, second: Topic): number {
  return first.correct / first.total - second.correct / second.total || second.total - first.total;
}

type Tally = Pick<Area, "correct" | "points" | "total">;
type Counts = MockScoreNotes["counts"];

/** A subject's or a topic's tally in the headline's unit, so the rows add up to it. */
function useTallyOf(counts: Counts) {
  const t = useExtracted();
  const number = useMockNumber();
  const inPoints = counts !== "rightAnswers";

  return ({ correct, points, total }: Tally) =>
    inPoints && points
      ? t("{correct} of {total}", { correct: number(points.earned), total: number(points.asked) })
      : t("{correct} of {total}", { correct: number(correct), total: number(total) });
}

export function useMockRange() {
  const formatRange = useFormatRange();
  const number = useMockNumber();
  return ({ high, low }: { high: number; low: number }) => formatRange(number(low), number(high));
}

const TOPICS_SHOWN = 5;

function TopicRows({ counts, topics }: { counts: Counts; topics: readonly Topic[] }) {
  const t = useExtracted();
  const tallyOf = useTallyOf(counts);
  const sorted = topics.toSorted(byShare);
  const hidden = sorted.length - TOPICS_SHOWN;
  const [open, setOpen] = useState(false);
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const focusOnOpen = useRef(false);

  useEffect(() => {
    if (open && focusOnOpen.current) {
      focusRevealedRow(listRef.current?.children[TOPICS_SHOWN]);
    }

    focusOnOpen.current = false;
  }, [open]);

  const toggle = () => {
    focusOnOpen.current = !open;
    setOpen(!open);
  };

  return (
    <>
      <ul className="flex flex-col" id={listId} ref={listRef}>
        {(open ? sorted : sorted.slice(0, TOPICS_SHOWN)).map((topic) => (
          <li
            className="border-border focus-visible:ring-ring/50 flex min-h-10 items-center justify-between gap-3 border-b py-2 text-sm outline-none last:border-b-0 focus-visible:ring-[3px]"
            key={topic.skillId}
          >
            <span className="text-muted-foreground min-w-0">{topic.name}</span>
            <span className="text-foreground shrink-0 font-mono text-xs tabular-nums">
              {tallyOf(topic)}
            </span>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <FoldRow
          controls={listId}
          label={
            open
              ? t("Show less")
              : t("{count, plural, one {# more topic} other {# more topics}}", { count: hidden })
          }
          onToggle={toggle}
          open={open}
        />
      )}
    </>
  );
}

function AreaFacts({ area, counts }: { area: Area; counts: Counts }) {
  const tallyOf = useTallyOf(counts);
  const range = useMockRange();
  const questions = useExamQuestionCount();

  return (
    <span className="@container flex min-w-0 flex-1">
      <span className="flex w-full flex-col gap-1 @xs:flex-row @xs:items-center @xs:gap-3">
        <span className="min-w-0 flex-1 font-medium wrap-break-word">
          {area.name}
          {area.score && (
            <span className="text-muted-foreground text-xs font-normal">
              {" · "}
              {questions(area.total)}
            </span>
          )}
        </span>
        {area.score && (
          <BandScale
            className="w-full @xs:w-20 @md:w-36"
            high={area.score.high}
            low={area.score.low}
            max={area.score.scale.max}
            min={area.score.scale.min}
          />
        )}
        <span className="shrink-0 font-mono text-xs tabular-nums @xs:w-[8ch] @xs:text-right">
          {area.score ? range(area.score) : tallyOf(area)}
        </span>
      </span>
    </span>
  );
}

function AreaRow({
  area,
  counts,
  topics,
}: {
  area: Area;
  counts: Counts;
  topics: readonly Topic[];
}) {
  if (topics.length === 0) {
    return (
      <StepRow className="gap-4">
        <AreaFacts area={area} counts={counts} />
      </StepRow>
    );
  }

  return (
    <li className="border-border border-b last:border-b-0">
      <Collapsible>
        <CollapsibleTrigger className="focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-4 rounded-lg py-3 text-left text-sm outline-none focus-visible:ring-[3px]">
          <AreaFacts area={area} counts={counts} />
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="pb-2 pl-4">
            <TopicRows counts={counts} topics={topics} />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

/** The widest range first: the subject the estimate is least sure of. */
function byWidth(first: Area, second: Area): number {
  const width = (area: Area) => (area.score ? area.score.high - area.score.low : 0);
  return width(second) - width(first);
}

export function hasBreakdown(result: MockResult): boolean {
  return result.areas.length > 1 || result.topics.length > 1;
}

/** `counts` is the unit the score above it is in, so the rows add up to it. */
export function MockResultBreakdown({ counts, result }: { counts: Counts; result: MockResult }) {
  const t = useExtracted();

  if (result.areas.length <= 1) {
    return (
      <ResultSection rows title={t("By topic")}>
        <TopicRows counts={counts} topics={result.topics} />
      </ResultSection>
    );
  }

  return (
    <ResultSection rows title={t("By subject")}>
      <StepRows>
        {result.areas.toSorted(byWidth).map((area) => (
          <AreaRow
            area={area}
            counts={counts}
            key={area.name}
            topics={result.topics.filter((topic) => topic.area === area.name)}
          />
        ))}
      </StepRows>
    </ResultSection>
  );
}

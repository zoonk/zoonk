"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { StepRow, StepRows } from "../_components/step-card";
import { useFormatRange } from "../_utils/range";
import { FoldRow, focusRevealedRow } from "../today/today-fold-row";
import { useMockNumber } from "./mock-labels";
import { ResultSection } from "./mock-result-section";

type Topic = MockResult["topics"][number];
type Area = MockResult["areas"][number];

function byShare(first: Topic, second: Topic): number {
  return first.correct / first.total - second.correct / second.total || second.total - first.total;
}

function useRightOf() {
  const t = useExtracted();
  const number = useMockNumber();

  return ({ correct, total }: { correct: number; total: number }) =>
    t("{correct} of {total}", { correct: number(correct), total: String(total) });
}

export function useMockRange() {
  const formatRange = useFormatRange();
  return ({ high, low }: { high: number; low: number }) => formatRange(String(low), String(high));
}

const TOPICS_SHOWN = 5;

function TopicRows({ topics }: { topics: readonly Topic[] }) {
  const t = useExtracted();
  const rightOf = useRightOf();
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
              {rightOf(topic)}
            </span>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <FoldRow
          controls={listId}
          done={false}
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

function AreaRow({ area, topics }: { area: Area; topics: readonly Topic[] }) {
  const rightOf = useRightOf();
  const range = useMockRange();
  const score = area.score ? range(area.score) : rightOf(area);

  const scoreClass = cn(
    "shrink-0 tabular-nums",
    area.score ? "text-readout text-sm" : "font-mono text-xs",
  );

  if (topics.length === 0) {
    return (
      <StepRow className="justify-between">
        <span className="min-w-0 font-medium">{area.name}</span>
        <span className={scoreClass}>{score}</span>
      </StepRow>
    );
  }

  return (
    <li className="border-border border-b last:border-b-0">
      <Collapsible>
        <CollapsibleTrigger className="focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-3 rounded-lg py-3 text-left text-sm outline-none focus-visible:ring-[3px]">
          <span className="min-w-0 flex-1 font-medium">{area.name}</span>
          <span className={scoreClass}>{score}</span>
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="pb-2 pl-4">
            <TopicRows topics={topics} />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

export function hasBreakdown(result: MockResult): boolean {
  return result.areas.length > 1 || result.topics.length > 1;
}

export function MockResultBreakdown({ result }: { result: MockResult }) {
  const t = useExtracted();

  if (result.areas.length <= 1) {
    return (
      <ResultSection rows title={t("By topic")}>
        <TopicRows topics={result.topics} />
      </ResultSection>
    );
  }

  return (
    <ResultSection rows title={t("By subject")}>
      <StepRows>
        {result.areas.map((area) => (
          <AreaRow
            area={area}
            key={area.name}
            topics={result.topics.filter((topic) => topic.area === area.name)}
          />
        ))}
      </StepRows>
    </ResultSection>
  );
}

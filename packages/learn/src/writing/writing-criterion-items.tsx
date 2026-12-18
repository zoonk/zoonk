"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowUpIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Disclosure } from "../_components/disclosure";
import {
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { DoneMark } from "../_components/status-mark";
import { useLevelName } from "./writing-labels";
import {
  CriterionStanding,
  LONG_NAME,
  type Score,
  ScoreValue,
  ScoredName,
  useScoresWidth,
} from "./writing-scored-name";

type Item = NonNullable<WritingResult["criteria"][number]["items"]>[number];

function MarkedLine({
  children,
  className,
  label,
  mark,
  score,
}: {
  children: string;
  className?: string;
  label: string;
  mark: React.ReactNode;
  score?: Score | null;
}) {
  return (
    <li className={cn("flex items-start gap-2.5 text-sm", className)}>
      <LineMarker>
        <span aria-hidden="true" className="flex size-4 items-center justify-center">
          {mark}
        </span>
      </LineMarker>
      <span className="min-w-0 text-pretty">
        <span className="sr-only">{`${label}: `}</span>
        {children}
      </span>
      {score && <ScoreValue className="ms-auto shrink-0 ps-1.5 leading-5" score={score} />}
    </li>
  );
}

const RING_CLASS = "size-3 rounded-full ring-2 ring-inset";

function ItemSteps({ item }: { item: Item }) {
  const t = useExtracted();

  return (
    <ul className="flex flex-col gap-2">
      {item.met && (
        <MarkedLine
          label={t("Your answer")}
          mark={item.next ? <span className={cn(RING_CLASS, "ring-success")} /> : <DoneMark />}
        >
          {item.met}
        </MarkedLine>
      )}
      {item.next && (
        <MarkedLine
          className="text-muted-foreground"
          label={t("For full marks")}
          mark={<ArrowUpIcon className="size-4" />}
        >
          {item.next}
        </MarkedLine>
      )}
    </ul>
  );
}

function CheckItem({ item }: { item: Item }) {
  const levelName = useLevelName();

  return (
    <MarkedLine
      className={cn(
        "py-1.25 first:pt-0 last:pb-0",
        item.level !== "complete" && "text-muted-foreground",
      )}
      label={levelName(item.level)}
      mark={
        item.level === "complete" ? (
          <DoneMark />
        ) : (
          <span className={cn(RING_CLASS, "ring-foreground/30 size-2.5 ring-[1.5px]")} />
        )
      }
      score={toScore(item.points)}
    >
      {item.description}
    </MarkedLine>
  );
}

function toScore(points: Item["points"]): Score | null {
  return points && points.max > 0
    ? {
        decimals: points.decimals,
        max: points.max,
        range: { high: points.earned, low: points.earned },
      }
    : null;
}

export function CriterionItems({ items }: { items: readonly Item[] }) {
  const scoresWidth = useScoresWidth()(items.map(({ points }) => toScore(points)));

  const stacked = items.some(({ description, met }) => met && description.length > LONG_NAME);

  if (items.length === 0) {
    return null;
  }

  return (
    <ul className="flex flex-col">
      {items.map((item) =>
        item.met === null ? (
          <CheckItem item={item} key={item.description} />
        ) : (
          <li
            className="border-border flex flex-col gap-3 border-b py-4 first:pt-0 last:border-b-0 last:pb-0"
            key={item.description}
          >
            <ScoredName
              level={item.level}
              name={item.description}
              score={toScore(item.points)}
              scoresWidth={scoresWidth}
              stacked={stacked}
            />
            <ItemSteps item={item} />
          </li>
        ),
      )}
    </ul>
  );
}

/** One of the items a single criterion sums up, which opens to what the answer did and what it lacks. */
export function ItemRow({ item }: { item: Item }) {
  const levelName = useLevelName();
  const score = toScore(item.points);

  if (item.met === null) {
    return (
      <ListRow>
        <ListRowLeading>
          {item.level === "complete" ? (
            <DoneMark />
          ) : (
            <span
              aria-hidden="true"
              className={cn(RING_CLASS, "ring-foreground/30 size-2.5 ring-[1.5px]")}
            />
          )}
        </ListRowLeading>
        <ListRowBody>
          <ListRowContent>
            <ListRowTitle className="font-normal">
              <span className="sr-only">{`${levelName(item.level)}: `}</span>
              {item.description}
            </ListRowTitle>
          </ListRowContent>
          {score && (
            <ListRowTrailing>
              <ScoreValue score={score} />
            </ListRowTrailing>
          )}
        </ListRowBody>
      </ListRow>
    );
  }

  return (
    <Disclosure
      description={<CriterionStanding level={item.level} score={score} />}
      icon={null}
      title={item.description}
    >
      <ItemSteps item={item} />
    </Disclosure>
  );
}

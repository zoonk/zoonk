"use client";

import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { areLong } from "@zoonk/core/library/drawings/long-part";
import { type LessonMap as LessonMapData } from "@zoonk/core/library/lessons/lesson-map";
import { LessonIconImage } from "@zoonk/learn/_components/lesson-icon";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { watchLayout } from "@zoonk/ui/lib/watch-layout";
import { isolateRightToLeft } from "@zoonk/utils/right-to-left";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import { SmallDrawing } from "../../drawings/small-drawing";
import { type IdeaSlot, getIdeaSlots, getSlotRows } from "../_utils/idea-slots";

type MapIdea = LessonMapData["ideas"][number];

type MapCases = NonNullable<MapIdea["cases"]>;

const LONG_BOX = { height: 84, width: 288 };

function IdeaCases({ cases, drawing }: { cases: MapCases; drawing?: LessonDrawing }) {
  const isLong = areLong(cases.map(({ part }) => part));

  return (
    <ul className="divide-border mt-2 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 divide-y">
      {cases.map(({ line, part, place, realName, word }) => (
        <li
          className={cn(
            "col-span-2 grid min-h-14 grid-cols-subgrid items-center first:pt-0 last:pb-0",
            isLong ? "gap-y-1.5 py-3" : "py-1.5",
          )}
          key={word}
        >
          {drawing && (
            <span
              className={cn("flex items-center", isLong ? "col-span-2" : "w-37 justify-center")}
            >
              <SmallDrawing
                box={isLong ? LONG_BOX : undefined}
                drawing={drawing}
                part={part}
                place={place}
              />
            </span>
          )}
          <span
            className={cn(
              "flex min-w-0 flex-col text-sm leading-snug",
              isLong ? "col-span-2" : "col-start-2",
            )}
          >
            <span className="font-semibold">{word}</span>
            {realName && <span className="font-medium">{realName}</span>}
            {line && (
              <span className="text-muted-foreground">
                <LessonRichText text={line} />
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function IdeaContent({ idea, number }: { idea: MapIdea; number: number }) {
  return (
    <>
      <span className="flex min-h-9 items-center gap-2">
        {idea.icon && (
          <LessonIconImage className="-ms-1 size-9 shrink-0" icon={idea.icon} size={36} />
        )}
        <span className="flex min-w-0 flex-col">
          <span aria-hidden="true" className="text-faint font-mono text-xs tabular-nums">
            {number}
          </span>
          {idea.label && (
            <span className="text-foreground text-sm leading-tight font-semibold tracking-tight text-balance wrap-break-word">
              {isolateRightToLeft(keepSpacedMarks(idea.label))}
            </span>
          )}
        </span>
      </span>
      <span
        className={cn(
          "mt-1.5 block text-sm leading-snug",
          idea.label ? "text-muted-foreground" : "text-foreground",
        )}
      >
        <LessonRichText text={idea.text} />
      </span>
    </>
  );
}

type Point = { x: number; y: number };

function centerIn({ box, rect }: { box: DOMRect; rect: DOMRect }): Point {
  return { x: rect.left + rect.width / 2 - box.left, y: rect.top + rect.height / 2 - box.top };
}

function branchPath({ from, to }: { from: Point; to: Point }): string {
  const middle = (from.y + to.y) / 2;
  return `M${from.x} ${from.y}C${from.x} ${middle} ${to.x} ${middle} ${to.x} ${to.y}`;
}

function readBranchPaths(root: HTMLElement): string[] {
  const box = root.getBoundingClientRect();
  const hub = root.querySelector("[data-slot=lesson-map-center]");

  if (!hub) {
    return [];
  }

  const from = centerIn({ box, rect: hub.getBoundingClientRect() });

  return [...root.querySelectorAll("[data-slot=lesson-map-idea]")].map((idea) =>
    branchPath({ from, to: centerIn({ box, rect: idea.getBoundingClientRect() }) }),
  );
}

/** A line from the center to each idea, drawn behind them, measured from where the layout put them. */
function useBranchPaths() {
  const ref = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<string[]>([]);

  useLayoutEffect(() => {
    const root = ref.current;

    if (!root) {
      return;
    }

    return watchLayout(() => setPaths(readBranchPaths(root)), [root]);
  }, []);

  return { paths, ref };
}

function slotPlacement({
  first,
  slot,
}: {
  first: number;
  slot: IdeaSlot;
}): CSSPropertiesWithVariables {
  const columns = { "-1": "1", "0": "1 / span 2", "1": "2" } as const;
  return { "--map-column": columns[slot.column], "--map-row": slot.row - first + 1 };
}

function MindMap({
  drawing,
  map: { ideas, what },
  title,
}: {
  drawing?: LessonDrawing;
  map: LessonMapData;
  title: string;
}) {
  const { paths, ref } = useBranchPaths();
  const slots = getIdeaSlots(ideas);
  const { first } = getSlotRows(slots);

  return (
    <div className="@container/lesson-map relative" ref={ref}>
      <svg
        aria-hidden="true"
        className="text-input contrast-more:text-foreground pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        {paths.map((path, index) => {
          const key = `branch-${index}`;
          return <path d={path} fill="none" key={key} stroke="currentColor" strokeWidth={1.5} />;
        })}
      </svg>

      <div className="relative grid grid-cols-1 gap-x-3 gap-y-5 @[20rem]/lesson-map:grid-cols-2 @[20rem]/lesson-map:gap-y-7">
        <div
          className="bg-background relative w-fit max-w-72 justify-self-center px-4 py-1 text-center text-balance @[20rem]/lesson-map:col-span-2 @[20rem]/lesson-map:row-(--map-row)"
          data-slot="lesson-map-center"
          style={{ "--map-row": 1 - first } as CSSPropertiesWithVariables}
        >
          <p className="text-title">{title}</p>
          {what && (
            <p className="text-muted-foreground mx-auto mt-1 max-w-56 text-sm leading-snug">
              {isolateRightToLeft(keepSpacedMarks(what))}
            </p>
          )}
        </div>

        <ol className="contents">
          {ideas.map((idea, index) => {
            const slot = slots[index];
            const key = `idea-${index}`;

            return (
              slot && (
                <li
                  className={cn(
                    "bg-card ring-border relative flex flex-col rounded-xl p-3 ring-1 ring-inset",
                    "@[20rem]/lesson-map:col-(--map-column) @[20rem]/lesson-map:row-(--map-row)",
                    slot.wide && "@[20rem]/lesson-map:col-span-2",
                    slot.column === 0 &&
                      !slot.wide &&
                      "@[20rem]/lesson-map:w-[calc((100%-0.75rem)/2)] @[20rem]/lesson-map:justify-self-center",
                  )}
                  data-slot="lesson-map-idea"
                  key={key}
                  style={slotPlacement({ first, slot })}
                >
                  <IdeaContent idea={idea} number={index + 1} />
                  {idea.cases && <IdeaCases cases={idea.cases} drawing={drawing} />}
                </li>
              )
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function NestingNote() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground mt-4 text-start text-sm">
      {t({
        description:
          "Under a lesson map whose ideas are levels, the smallest first, such as an organism inside a population.",
        message: "Each level sits inside the next one.",
      })}
    </p>
  );
}

/** `drawing`: what the map's cases are drawn from. Without it they're told in words alone. */
export function LessonMap({
  drawing,
  map,
  title,
}: {
  drawing?: LessonDrawing;
  map: LessonMapData;
  title: string;
}) {
  return (
    <div className="w-full" data-shape={map.shape} data-slot="lesson-map">
      <MindMap drawing={drawing} map={map} title={title} />
      {map.shape === "nested" && <NestingNote />}
    </div>
  );
}

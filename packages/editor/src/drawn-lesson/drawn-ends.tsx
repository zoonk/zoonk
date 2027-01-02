"use client";

import { type DrawnDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { type DrawnBoard as Board } from "@zoonk/core/library/drawings/drawn-contract";
import { type DrawnLine as Line } from "@zoonk/core/library/drawings/drawn-lines";
import { SmallDrawing } from "@zoonk/player/drawings/small-drawing";
import { DrawnIcon, type Editing, Lines } from "./drawn-parts";

const ENDING_BOX = { height: 72, width: 140 };

/** What's asked last: the endings to pick from, then each thing asked about with why its answer is right. */
export function DrawnBoard({
  board: { asks, endings },
  detail,
  lines,
  ...editing
}: Editing & { board: Board; detail: DrawnDetail; lines: readonly Line[] }) {
  const under = (at: string) => lines.filter((line) => line.at.startsWith(at));

  return (
    <div className="flex max-w-2xl flex-col gap-10">
      <Lines {...editing} lines={under("question.text")} />
      <ul className="grid gap-6 sm:grid-cols-3">
        {endings.map(({ groupId, part, place }, index) => (
          <li className="flex min-w-0 flex-col gap-3" key={groupId}>
            {part && (
              <span className="flex h-18 items-center">
                <SmallDrawing box={ENDING_BOX} drawing={detail.drawing} part={part} place={place} />
              </span>
            )}
            <Lines {...editing} lines={under(`question.places.${index}.`)} />
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-8">
        {asks.map(({ icon, itemId }, index) => (
          <li className="flex gap-4" key={itemId}>
            <DrawnIcon detail={detail} name={icon} size={48} />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <Lines {...editing} lines={under(`question.put.${index}.`)} />
            </div>
          </li>
        ))}
      </ul>
      <Lines {...editing} lines={under("question.explanation")} />
    </div>
  );
}

const toGroup = ({ at }: Line) => at.split(".").slice(0, -1).join(".");

/** Lines that belong together, by the part of the lesson's words they're in, such as `ideas.0`. */
function groupLines(lines: readonly Line[]): Line[][] {
  return [...Map.groupBy(lines, toGroup).values()];
}

/** What stays with them: the lesson's ideas, then what each case is called. */
export function DrawnMap({ lines, ...editing }: Editing & { lines: readonly Line[] }) {
  return (
    <ul className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
      {groupLines(lines).map((group) => (
        <li className="flex min-w-0 flex-col gap-2.5 first:lg:col-span-2" key={group[0]?.at}>
          <Lines {...editing} lines={group} />
        </li>
      ))}
    </ul>
  );
}

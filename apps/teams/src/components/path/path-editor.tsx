"use client";

import { useChange } from "@/components/use-change";
import { changePathAction } from "@/lib/actions/path-actions";
import {
  PART_STARTS,
  PATH_PARTS,
  type PathPart,
  partOfDay,
  sortRows,
} from "@zoonk/core/teams/path/path-parts";
import {
  MovablePart,
  MovableRow,
  MovableRows,
  type RowMove,
} from "@zoonk/learn/_components/movable-rows";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useOptimistic, useState } from "react";
import { MonthCard } from "./month-card";
import { usePartNames } from "./part-names";
import { type Choices } from "./row-fields";
import { RowSheet } from "./row-sheet";
import { type PathRow, type SeenPath, usePathRefusals, useRowTitle } from "./row-words";

type Placed = { before: string | null; row: PathRow };

/** Null when nothing changes. */
function toPlace(rows: readonly PathRow[], { id, overId, part }: RowMove): Placed | null {
  const row = rows.find((one) => one.id === id);
  const over = rows.find((one) => one.id === overId);

  if (!row) {
    return null;
  }

  if (!over) {
    const last = rows.findLast(({ thing }) => partOfDay(thing.day) === part);
    const start = PATH_PARTS.find((one) => one === part);
    const day = last?.thing.day ?? (start && PART_STARTS[start]);
    const isThere = last?.id === id || day === undefined;
    return isThere ? null : { before: null, row: withDay(row, day) };
  }

  const isDown = rows.indexOf(row) < rows.indexOf(over);
  const after = rows[rows.indexOf(over) + 1]?.id ?? null;
  return { before: isDown ? after : over.id, row: withDay(row, over.thing.day) };
}

function withDay(row: PathRow, day: number): PathRow {
  return { ...row, thing: { ...row.thing, at: day === 0 ? null : row.thing.at, day } };
}

function place(rows: PathRow[], { before, row }: Placed): PathRow[] {
  const others = rows.filter(({ id }) => id !== row.id);
  const at = others.findIndex(({ id }) => id === before);
  return sortRows(at === -1 ? [...others, row] : others.toSpliced(at, 0, row));
}

function EditorRow({ onOpen, row }: { onOpen: () => void; row: PathRow }) {
  const titleOf = useRowTitle();

  return (
    <MovableRow id={row.id} label={titleOf(row)}>
      <MonthCard onOpen={onOpen} row={row} />
    </MovableRow>
  );
}

export function PathEditor({
  choices,
  company,
  path: { id: pathId, people, rows: saved },
}: {
  choices: Choices;
  company: string;
  path: SeenPath;
}) {
  const t = useExtracted();
  const nameOf = usePartNames();
  const refusals = usePathRefusals();
  const { change } = useChange();
  const [rows, move] = useOptimistic(saved, place);
  const [opened, setOpened] = useState<PathRow | null>(null);
  const [addsTo, setAddsTo] = useState<PathPart | null>(null);
  const byPart = Map.groupBy(rows, ({ thing }) => partOfDay(thing.day));

  const drop = (moved: RowMove) => {
    const placed = toPlace(rows, moved);

    if (!placed) {
      return;
    }

    // Among hours, an hour says the place, so it's the hour somebody changes.
    const isHeld = place(rows, placed).every(({ id }, index) => id === rows[index]?.id);

    if (isHeld) {
      setOpened(placed.row);
      return;
    }

    change(
      () => {
        move(placed);

        return changePathAction(company, {
          change: {
            before: placed.before,
            kind: "row",
            rowId: placed.row.id,
            thing: placed.row.thing,
          },
          pathId,
        });
      },
      { refusals },
    );
  };

  return (
    <MovableRows onMove={drop}>
      <div className="grid gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
        {PATH_PARTS.map((part) => {
          const mine = byPart.get(part) ?? [];

          return (
            <section className="flex min-w-0 flex-col gap-4" key={part}>
              <h2 className="before:bg-foreground relative flex flex-col gap-4 text-base font-semibold before:size-3 before:rounded-full">
                <span
                  aria-hidden="true"
                  className="bg-surface-3 absolute inset-s-4 inset-e-0 top-[5px] h-0.5 rounded-full forced-color-adjust-none xl:-inset-e-4 xl:[section:last-child_&]:inset-e-0"
                />
                {nameOf[part]}
              </h2>
              <MovablePart
                add={
                  <button
                    aria-label={t({
                      description:
                        "A button with a plus, under one part of a new person's first month, such as “Day one”. {part} is that part.",
                      message: "Add to {part}",
                      values: { part: nameOf[part] },
                    })}
                    className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex h-11 w-full items-center justify-center rounded-lg outline-none focus-visible:ring-[3px]"
                    onClick={() => setAddsTo(part)}
                    type="button"
                  >
                    <PlusIcon aria-hidden="true" className="size-4" />
                  </button>
                }
                ids={mine.map(({ id }) => id)}
                label={nameOf[part]}
                part={part}
              >
                {mine.map((row) => (
                  <EditorRow key={row.id} onOpen={() => setOpened(row)} row={row} />
                ))}
              </MovablePart>
            </section>
          );
        })}
      </div>
      {addsTo && (
        <RowSheet
          choices={choices}
          company={company}
          day={PART_STARTS[addsTo]}
          onClose={() => setAddsTo(null)}
          pathId={pathId}
          people={people}
          row={null}
        />
      )}
      {opened && (
        <RowSheet
          choices={choices}
          company={company}
          key={opened.id}
          onClose={() => setOpened(null)}
          pathId={pathId}
          people={people}
          row={opened}
        />
      )}
    </MovableRows>
  );
}

"use client";

import { useChange } from "@/components/use-change";
import { changePathAction } from "@/lib/actions/path-actions";
import { PART_STARTS, PATH_PARTS, partOfDay, sortRows } from "@zoonk/core/teams/path/path-parts";
import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  MovablePart,
  MovableRow,
  MovableRows,
  type RowMove,
} from "@zoonk/learn/_components/movable-rows";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { cn } from "@zoonk/ui/lib/utils";
import { useOptimistic, useState } from "react";
import { MonthIcon } from "./month-icon";
import { usePartNames } from "./part-names";
import { type Choices } from "./row-fields";
import { RowSheet } from "./row-sheet";
import {
  type PathRow,
  type SeenPath,
  isPicked,
  usePathRefusals,
  useRowEnd,
  useRowTitle,
} from "./row-words";

type Placed = { before: string | null; row: PathRow };

/** The day and the place a row gets where it was dropped. Null when nothing changes. */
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
  const endOf = useRowEnd();
  const { id, isRequired, thing } = row;

  return (
    <MovableRow id={id} label={titleOf(row)}>
      <ListRowButton chevron={false} onClick={onOpen}>
        <ListRowIcon>
          <MonthIcon day={thing.day} isRequired={isRequired} kind={thing.kind} />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle className={cn(!isPicked(row) && "text-muted-foreground")}>
            {titleOf(row)}
          </ListRowTitle>
        </ListRowContent>
        <ListRowTrailing className="font-sans">{endOf(row)}</ListRowTrailing>
      </ListRowButton>
    </MovableRow>
  );
}

/** The first month on one page. A row opens what it is, and its handle moves it to another day. */
export function PathEditor({
  choices,
  company,
  path: { id: pathId, people, rows: saved },
}: {
  choices: Choices;
  company: string;
  path: SeenPath;
}) {
  const nameOf = usePartNames();
  const refusals = usePathRefusals();
  const { change } = useChange();
  const [rows, move] = useOptimistic(saved, place);
  const [opened, setOpened] = useState<PathRow | null>(null);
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
      <div className="grid gap-x-10 gap-y-9 lg:grid-cols-2">
        {PATH_PARTS.map((part) => {
          const mine = byPart.get(part) ?? [];

          return (
            <PageSection key={part}>
              <PageSectionTitle>{nameOf[part]}</PageSectionTitle>
              <div className="divided-rows flex flex-col" data-list="flat">
                <MovablePart ids={mine.map(({ id }) => id)} part={part}>
                  {mine.map((row) => (
                    <EditorRow key={row.id} onOpen={() => setOpened(row)} row={row} />
                  ))}
                </MovablePart>
              </div>
            </PageSection>
          );
        })}
      </div>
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

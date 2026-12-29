"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SortableGrip, SortableList } from "@zoonk/learn/_components/sortable-list";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { AFTER_REMOVAL, useRemoval } from "../use-removal";

const MAX_LINE = 4000;
const MAX_LINES = 60;

const LIST_MARK = /^(?:[•·▪◦‣●○■□*–—-]|\d{1,2}[.)])\s+/u;

/** A list copied from another posting: its lines, without the marks they were listed with. */
function toPastedLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim().replace(LIST_MARK, ""))
    .filter(Boolean);
}

const LINE_BUTTON_CLASS =
  "focus-visible:ring-ring/50 ring-offset-background flex min-w-0 flex-1 items-center gap-3 rounded-md text-left ring-offset-4 outline-none focus-visible:ring-[3px]";

function OpenLine({
  children,
  label,
  onChange,
  onDone,
  onPasteList,
  onRemove,
  removes,
  titleId,
  value,
}: {
  children?: React.ReactNode;
  label: string;
  onChange: (value: string) => void;
  /** Goes on to a new line, as Enter does in a list. */
  onDone: () => void;
  /** None in a paragraph, which keeps its line breaks. */
  onPasteList?: (lines: string[]) => void;
  onRemove: (event: React.MouseEvent) => void;
  /** The line as a screen reader hears it on what removes it. A paragraph is too long to repeat. */
  removes: string | null;
  /** The section's own title, which tells its lines from another's. */
  titleId: string;
  value: string;
}) {
  const t = useExtracted();
  const id = useId();

  return (
    <div className="bg-muted/50 -mx-bleed flex flex-col gap-3 rounded-xl p-3">
      <div className="flex items-center gap-2">
        <Textarea
          aria-label={label}
          autoFocus
          className="bg-background min-h-control flex-1"
          maxLength={MAX_LINE}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onDone();
            }
          }}
          onPaste={(event) => {
            const pasted = toPastedLines(event.clipboardData.getData("text/plain"));

            if (onPasteList && pasted.length > 1) {
              event.preventDefault();
              onPasteList(pasted);
            }
          }}
          rows={1}
          value={value}
        />
        <Button
          aria-label={
            removes
              ? t({
                  description: "[button] For screen readers: takes something off a list.",
                  message: "Remove “{title}”",
                  values: { title: removes },
                })
              : t({
                  description: "[company-content] Takes one line out of a job.",
                  id: "removeCompanyContent",
                  message: "Remove",
                })
          }
          aria-labelledby={`${id} ${titleId}`}
          id={id}
          onClick={onRemove}
          size="icon"
          variant="ghost"
        >
          <Trash2Icon aria-hidden="true" />
        </Button>
      </div>
      {children}
    </div>
  );
}

function ClosedLine({
  canMove,
  isParagraph,
  lessons,
  onOpen,
  text,
}: {
  canMove: boolean;
  isParagraph: boolean;
  lessons: number;
  onOpen: () => void;
  text: string;
}) {
  const t = useExtracted();

  if (isParagraph) {
    return (
      <button
        {...AFTER_REMOVAL}
        className={cn(LINE_BUTTON_CLASS, "min-h-11 py-1")}
        onClick={onOpen}
        type="button"
      >
        <span className="text-sm leading-6 text-pretty wrap-anywhere">{text}</span>
      </button>
    );
  }

  return (
    <ListRow className="items-center">
      {canMove && (
        <span className="-me-2.5 flex shrink-0">
          <SortableGrip label={t("Move “{title}”", { title: text })} />
        </span>
      )}
      <button {...AFTER_REMOVAL} className={LINE_BUTTON_CLASS} onClick={onOpen} type="button">
        <ListRowContent>
          <ListRowTitle className="font-normal text-pretty wrap-anywhere">{text}</ListRowTitle>
        </ListRowContent>
        {lessons > 0 && (
          <ListRowTrailing>
            {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
          </ListRowTrailing>
        )}
      </button>
    </ListRow>
  );
}

/** One part of a posting, in the order people read it: each line opens, moves and goes on its own. */
export function JobLines({
  countLessons,
  isParagraph = false,
  lines,
  note,
  onChange,
  onOpen,
  open,
  renderOpen,
  title,
}: {
  countLessons?: (line: string) => number;
  isParagraph?: boolean;
  lines: readonly string[];
  /** Under the lines, such as what a teammate changed meanwhile. */
  note?: React.ReactNode;
  onChange: (lines: string[]) => void;
  /** Null once none is open. */
  onOpen: (line: number | null) => void;
  open: number | null;
  /** What an open line has beside its words. */
  renderOpen?: (line: string) => React.ReactNode;
  title: string;
}) {
  const t = useExtracted();
  const canMove = !isParagraph && lines.length > 1;
  const ownId = useId();
  const titleId = `${ownId}-title`;
  const { list, note: removal, remove } = useRemoval();

  const replace = (index: number, value: string) =>
    onChange(lines.map((line, at) => (at === index ? value : line)));

  const addAfter = (index: number) => {
    const kept = lines.filter((line, at) => at > index || line.trim() !== "");
    const place = kept.length - (lines.length - index - 1);
    onChange([...kept.slice(0, place), "", ...kept.slice(place)]);
    onOpen(place);
  };

  const pasteAfter = (index: number, pasted: string[]) => {
    const before = lines.slice(0, index + 1).filter((line) => line.trim() !== "");
    const next = [...before, ...pasted, ...lines.slice(index + 1)].slice(0, MAX_LINES);
    onChange(next);
    onOpen(Math.min(before.length + pasted.length, next.length) - 1);
  };

  return (
    <PageSection className="gap-1">
      <PageSectionTitle id={titleId}>{title}</PageSectionTitle>
      {removal}
      <div ref={list}>
        <ListGroup className={cn(isParagraph && "divide-y-0")}>
          {lines.length > 0 && (
            <SortableList
              items={lines.map((label, index) => ({ id: String(index), label }))}
              label={title}
              onReorder={(ids) => {
                onOpen(null);
                onChange(ids.flatMap((id) => lines[Number(id)] ?? []));
              }}
              renderItem={(item) => {
                const index = Number(item.id);

                return index === open ? (
                  <OpenLine
                    label={title}
                    onChange={(value) => replace(index, value)}
                    onDone={() => addAfter(index)}
                    onPasteList={isParagraph ? undefined : (pasted) => pasteAfter(index, pasted)}
                    onRemove={(event) =>
                      remove({
                        event,
                        index,
                        name: isParagraph || !item.label.trim() ? title : item.label,
                        onRemove: () => {
                          onChange(lines.filter((_line, at) => at !== index));
                          onOpen(null);
                        },
                      })
                    }
                    removes={isParagraph ? null : item.label.trim() || null}
                    titleId={titleId}
                    value={item.label}
                  >
                    {renderOpen?.(item.label)}
                  </OpenLine>
                ) : (
                  <ClosedLine
                    canMove={canMove}
                    isParagraph={isParagraph}
                    lessons={countLessons?.(item.label) ?? 0}
                    onOpen={() => onOpen(index)}
                    text={item.label}
                  />
                );
              }}
              variant="rows"
            />
          )}
          {lines.length < MAX_LINES && (!isParagraph || lines.length === 0) && (
            <div>
              <button
                {...AFTER_REMOVAL}
                aria-labelledby={`${ownId}-add ${titleId}`}
                className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-[3px]"
                id={`${ownId}-add`}
                onClick={() => addAfter(lines.length - 1)}
                type="button"
              >
                <PlusIcon aria-hidden="true" className="size-4" />
                {t({
                  description: "Adds a line to a part of a job, such as a benefit.",
                  message: "Add a line",
                })}
              </button>
            </div>
          )}
        </ListGroup>
      </div>
      {note}
    </PageSection>
  );
}

"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { type JsonObject } from "@zoonk/utils/json";
import { CheckIcon, PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Edit, readText, writeAt } from "./content-paths";
import { EditableLine, type RowTools } from "./editable-line";
import { type Block, type Line, type Missing, type Row, type Rows, listLines } from "./layout";
import { LessonWords } from "./lesson-words";
import { useAddWords, useHintWords } from "./use-hint-words";

type AskLine = NonNullable<React.ComponentProps<typeof EditableLine>["ask"]>;

export type BlocksProps = {
  /** Has our AI write a line again; what it answers lands in the line it was asked for. */
  askFor?: (line: Line, words: Pick<AskLine["place"], "role" | "screen">) => AskLine;
  canEdit: boolean;
  /** Lines someone else changed too. */
  conflicts?: readonly string[][];
  language: string;
  /** What's live, to show what this person changed and what someone else wrote. */
  live: JsonObject | null;
  missing: Missing | null;
  onEdit: (edit: Edit) => void;
};

const ROLE_CLASS: Record<Line["role"], string> = {
  answer: "",
  note: "text-muted-foreground text-sm leading-6",
  text: "",
  title: "text-section",
};

function isAt(path: readonly string[], other: readonly string[]): boolean {
  return path.join("\n") === other.join("\n");
}

/** Everything around a line as our AI reads it, which answer is right included. */
function toScreenWords(blocks: readonly Block[]): string {
  const rights = new Set(
    blocks.flatMap((block) =>
      block.kind === "rows"
        ? block.rows.flatMap((row) => (row.mark?.isOn ? (row.lines[0]?.path.join("\n") ?? []) : []))
        : [],
    ),
  );

  return listLines(blocks)
    .filter((line) => line.text.trim() !== "")
    .map((line) => (rights.has(line.path.join("\n")) ? `${line.text} (right)` : line.text))
    .join("\n");
}

function toAskedRole(line: Line, isRight: boolean | undefined): AskLine["place"]["role"] {
  if (line.role === "title") {
    return "title";
  }

  if (line.role !== "answer" || isRight === undefined) {
    return "text";
  }

  return isRight ? "rightAnswer" : "wrongAnswer";
}

function BlockLine({
  blocks,
  isRight,
  line,
  tools,
  ...props
}: BlocksProps & {
  blocks: readonly Block[];
  /** Whether it's the right answer, for a line that is one. */
  isRight?: boolean;
  line: Line;
  tools?: RowTools;
}) {
  const hints = useHintWords();
  const { askFor, canEdit, conflicts = [], language, live, missing, onEdit } = props;
  const was = live ? readText(live, line.path) : "";

  if (!canEdit) {
    return line.text.trim() === "" ? null : (
      <div className={cn("min-w-0 wrap-anywhere", ROLE_CLASS[line.role])}>
        <LessonWords as={line.role} language={language} text={line.text} />
      </div>
    );
  }

  return (
    <div className={cn("min-w-0 wrap-anywhere", ROLE_CLASS[line.role])}>
      <EditableLine
        ask={askFor?.(line, { role: toAskedRole(line, isRight), screen: toScreenWords(blocks) })}
        hint={hints[line.hint]}
        isChanged={live !== null && line.text !== was}
        isMissing={missing?.kind === "text" && isAt(missing.path, line.path)}
        language={language}
        line={line}
        onChange={(text) => onEdit(writeAt(line.path, text))}
        theirs={conflicts.some((path) => isAt(path, line.path)) ? was : undefined}
        tools={tools}
      />
    </div>
  );
}

const MARK_CLASS =
  "mt-1 grid size-4 shrink-0 place-items-center rounded-full border aria-checked:border-transparent";

function RowMark({
  canEdit,
  isMany,
  mark: { isOn, of, toggle },
  name,
  onEdit,
}: Pick<BlocksProps, "canEdit" | "onEdit"> & {
  isMany: boolean;
  mark: NonNullable<Row["mark"]>;
  name: string;
}) {
  const t = useExtracted();
  const label = of === "right" ? t("Right answer") : t("The step with the mistake");
  const Icon = of === "right" ? CheckIcon : XIcon;

  const look = cn(
    MARK_CLASS,
    isOn && (of === "right" ? "bg-success text-background" : "bg-destructive text-background"),
    isOn && "border-transparent",
  );

  const glyph = isOn && <Icon aria-hidden="true" className="size-3" strokeWidth={3} />;

  if (!canEdit) {
    return (
      <span aria-label={isOn ? label : undefined} className={look} role={isOn ? "img" : undefined}>
        {glyph}
      </span>
    );
  }

  return (
    <button
      aria-checked={isOn}
      aria-label={name ? `${label}: ${name}` : label}
      className={cn(
        look,
        "hit-area focus-visible:ring-ring/50 relative outline-none focus-visible:ring-[3px]",
      )}
      onClick={() => onEdit(toggle)}
      role={isMany ? "checkbox" : "radio"}
      type="button"
    >
      {glyph}
    </button>
  );
}

function TrueOrFalse({ isTrue }: { isTrue: boolean }) {
  const t = useExtracted();

  return isTrue
    ? t({ description: "An answer to a true or false question.", message: "True" })
    : t({ description: "An answer to a true or false question.", message: "False" });
}

function BlockRow({
  blocks,
  index,
  onMoved,
  onRemoved,
  picture,
  row,
  rows: { isNumbered, marks },
  ...props
}: BlocksProps & {
  blocks: readonly Block[];
  index: number;
  onMoved: (index: number, by: -1 | 1) => void;
  onRemoved: (index: number) => void;
  picture?: string;
  row: Row;
  rows: Rows;
}) {
  const { canEdit, onEdit } = props;
  const { inner, lines, mark, move, remove } = row;

  const run = (edit: Edit | null | undefined, follow: () => void) =>
    edit
      ? () => {
          follow();
          onEdit(edit);
        }
      : undefined;

  const tools = {
    onDelete: run(remove, () => onRemoved(index)),
    onDown: run(move?.down, () => onMoved(index, 1)),
    onUp: run(move?.up, () => onMoved(index, -1)),
  };

  return (
    <li className="flex items-start gap-2.5">
      {isNumbered && !mark && (
        <span
          aria-hidden="true"
          className="text-muted-foreground w-4 shrink-0 font-mono text-xs leading-7 tabular-nums"
        >
          {index + 1}
        </span>
      )}
      {mark && (
        <RowMark
          canEdit={canEdit}
          isMany={marks === "many"}
          mark={mark}
          name={lines[0]?.text ?? ""}
          onEdit={onEdit}
        />
      )}
      <div className={cn("flex min-w-0 flex-1 flex-col gap-1.5", inner && "gap-3")}>
        {picture && (
          // oxlint-disable-next-line next/no-img-element -- A stored lesson picture, already sized.
          <img alt="" className="mb-1.5 max-w-40 rounded-lg border" src={picture} />
        )}
        {lines.length === 0 && <TrueOrFalse isTrue={row.id === "true"} />}
        {lines.map((line, place) => (
          <BlockLine
            {...props}
            blocks={blocks}
            isRight={mark?.of === "right" ? mark.isOn : undefined}
            key={line.path.join(".")}
            line={line}
            tools={place === 0 ? tools : undefined}
          />
        ))}
        {inner && <BlockRows {...props} blocks={blocks} rows={inner} />}
      </div>
    </li>
  );
}

/** Follows a row that has no id as it moves, so the line someone has open goes along with it. */
function useRowKeys(rows: readonly Row[]) {
  const [places, setPlaces] = useState<readonly number[]>([]);
  const placeOf = (index: number) => places[index] ?? index + Math.max(0, ...places) + 1;

  return {
    forget: (index: number) => setPlaces(rows.map((_, at) => placeOf(at)).toSpliced(index, 1)),
    keyOf: (index: number) => rows[index]?.id ?? String(placeOf(index)),
    swap: (index: number, by: -1 | 1) => {
      const now = rows.map((_, at) => placeOf(at));
      setPlaces(now.with(index, placeOf(index + by)).with(index + by, placeOf(index)));
    },
  };
}

function BlockRows({
  blocks,
  pictures,
  rows,
  ...props
}: BlocksProps & {
  blocks: readonly Block[];
  /** What each answer shows, by its id. */
  pictures?: Record<string, string>;
  rows: Rows;
}) {
  const t = useExtracted();
  const words = useAddWords();
  const { canEdit, missing, onEdit } = props;
  const { add, marks } = rows;
  const isUnmarked = missing?.kind === "mark" && marks !== "none";
  const { forget, keyOf, swap } = useRowKeys(rows.rows);

  if (rows.rows.length === 0 && !canEdit) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-3" data-missing={isUnmarked || undefined}>
      <ul
        aria-label={marks === "one" ? t("Right answer") : undefined}
        className="flex w-full flex-col gap-4"
        role={marks === "one" ? "radiogroup" : undefined}
      >
        {rows.rows.map((row, index) => (
          <BlockRow
            {...props}
            blocks={blocks}
            index={index}
            key={keyOf(index)}
            onMoved={swap}
            onRemoved={forget}
            picture={pictures?.[row.id ?? ""]}
            row={row}
            rows={rows}
          />
        ))}
      </ul>
      {isUnmarked && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("Tap the circle beside the right answer.")}
        </p>
      )}
      {canEdit && add && (
        <Button
          className="text-muted-foreground"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onEdit(add.apply)}
          variant="ghost"
        >
          {words[add.words]}
        </Button>
      )}
    </div>
  );
}

/** What a screen or a question says, where people read it, each part open to change. */
export function ContentBlocks({
  blocks,
  pictures,
  ...props
}: BlocksProps & { blocks: readonly Block[]; pictures?: Record<string, string> }) {
  return blocks.map((block) =>
    block.kind === "line" ? (
      <BlockLine {...props} blocks={blocks} key={block.line.path.join(".")} line={block.line} />
    ) : (
      <BlockRows {...props} blocks={blocks} key={block.key} pictures={pictures} rows={block} />
    ),
  );
}

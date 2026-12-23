import { MAX_CHOICE_OPTIONS } from "@zoonk/core/library/steps/contract/choice-limits";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import {
  type JsonValue,
  readAt,
  readList,
  readText,
  removeAt,
  swapRows,
  writeList,
} from "./content-paths";
import { type AddWords, type Block, type Hint, type Line, type Row, type Rows } from "./layout";

/** Reads one kind of screen's or question's content. */
export type Fields = (content: JsonObject) => Block[];

/** Stands for an id until the row is added. */
export const NEW_ID = "new-id";

function withNewIds(value: JsonValue): JsonValue {
  if (Array.isArray(value)) {
    return value.map((entry) => withNewIds(entry));
  }

  if (isJsonObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, withNewIds(entry)]),
    );
  }

  return value === NEW_ID ? crypto.randomUUID() : value;
}

type LineOptions = Partial<Pick<Line, "isOptional" | "role" | "whenEmpty">>;

export function toLine(
  content: JsonObject,
  path: string[],
  hint: Hint,
  { isOptional = false, role = "text", whenEmpty }: LineOptions = {},
): Line {
  return { hint, isOptional, path, role, text: readText(content, path), whenEmpty };
}

export function line(...args: Parameters<typeof toLine>): Block {
  return { kind: "line", line: toLine(...args) };
}

/** An optional line a screen may show, only while it has one. */
export function lineWhenThere(...args: Parameters<typeof toLine>): Block[] {
  const [content, path] = args;
  return typeof readAt(content, path) === "string" ? [line(...args)] : [];
}

type RowsOptions = {
  add: AddWords;
  content: JsonObject;
  inner?: (row: JsonObject, index: number) => Rows;
  isOrdered?: boolean;
  lines: (path: string[], index: number, row: JsonValue) => Line[];
  /** What a new row starts as. */
  make: JsonValue;
  mark?: (row: JsonValue, index: number) => NonNullable<Row["mark"]>;
  marks?: Rows["marks"];
  max?: number;
  min: number;
  path: string[];
  /** Only these rows of the list belong here. */
  where?: (row: JsonValue) => boolean;
};

function toId(row: JsonValue): string | null {
  return isJsonObject(row) && typeof row.id === "string" ? row.id : null;
}

export function toRows({
  add,
  content,
  inner,
  isOrdered = false,
  lines,
  make,
  mark,
  marks = "none",
  max = Number.POSITIVE_INFINITY,
  min,
  path,
  where = () => true,
}: RowsOptions): Rows {
  const list = readList(content, path);
  const shown = list.flatMap((row, index) => (where(row) ? [{ index, row }] : []));

  const swap = (from: number, to: number) =>
    shown[to] === undefined ? null : swapRows(path, from, shown[to].index);

  return {
    add:
      list.length < max
        ? { apply: writeList(path, (rows) => [...rows, withNewIds(make)]), words: add }
        : null,
    isNumbered: isOrdered,
    key: path.join("."),
    marks,
    rows: shown.map(({ index, row }, place) => ({
      id: toId(row),
      inner: inner && isJsonObject(row) ? inner(row, index) : undefined,
      lines: lines([...path, String(index)], index, row),
      mark: mark?.(row, index),
      move: isOrdered ? { down: swap(index, place + 1), up: swap(index, place - 1) } : undefined,
      remove: shown.length > min ? removeAt([...path, String(index)]) : null,
    })),
  };
}

function isRight(row: JsonValue): boolean {
  return isJsonObject(row) && row.isCorrect === true;
}

export function toChoices({
  content,
  hasReasons = true,
  max = MAX_CHOICE_OPTIONS,
  path,
}: {
  content: JsonObject;
  hasReasons?: boolean;
  max?: number;
  path: string[];
}): Block {
  const options = readList(content, path);
  const [first] = options;
  const selects = content.select ?? 1;
  const isMany = selects !== 1;
  const areShown = options.some((option) => isJsonObject(option) && option.picture !== undefined);
  const keeps = (key: string) => isJsonObject(first) && key in first;
  const hasIds = first === undefined || keeps("id");

  const pick = (index: number) =>
    writeList(path, (rows) =>
      rows.map((row, place) => {
        const isPicked = isMany ? isRight(row) !== (place === index) : place === index;
        return isJsonObject(row) ? { ...row, isCorrect: isPicked } : row;
      }),
    );

  return {
    kind: "rows",
    ...toRows({
      add: "answer",
      content,
      lines: (at, _index, row) => [
        toLine(content, [...at, "text"], "answer", { role: "answer" }),
        ...(hasReasons
          ? [
              toLine(content, [...at, "reason"], isRight(row) ? "reason" : "wrongReason", {
                role: "note",
              }),
            ]
          : []),
      ],
      make: {
        isCorrect: false,
        text: "",
        ...(hasIds && { id: NEW_ID }),
        ...(hasReasons && { reason: "" }),
        ...(keeps("misconception") && { misconception: null }),
      },
      mark: (row, index) => ({ isOn: isRight(row), of: "right", toggle: pick(index) }),
      marks: isMany ? "many" : "one",
      // Every answer of a question with pictures needs a drawing of its own.
      max: areShown ? options.length : max,
      min: 2,
      path,
    }),
  };
}

/** A list whose rows are only text, such as what a good answer mentions. */
export function toTexts({
  add,
  content,
  hint,
  isOrdered,
  min,
  path,
}: Pick<RowsOptions, "add" | "content" | "isOrdered" | "min" | "path"> & { hint: Hint }): Block {
  return {
    kind: "rows",
    ...toRows({
      add,
      content,
      isOrdered,
      lines: (at) => [toLine(content, at, hint)],
      make: "",
      min,
      path,
    }),
  };
}

export function openAnswer(content: JsonObject): Block[] {
  return [
    toTexts({ add: "keyPoint", content, hint: "keyPoint", min: 1, path: ["keyPoints"] }),
    toTexts({ add: "accepted", content, hint: "accepted", min: 0, path: ["acceptedAnswers"] }),
  ];
}

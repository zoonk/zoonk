import { getFormattingLocale } from "@zoonk/utils/locale";
import { getNumberFormatter } from "@zoonk/utils/localized-number";
import { z } from "zod";
import { idSchema, labelSchema, uniqueIdsSchema } from "../../steps/contract/content-schemas";

const MAX_SIDE = 3;
export const MAX_MINOR = 999_999_999;
export const SCALE = 100;
const valueSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("label"), text: labelSchema }),
  z.strictObject({ day: z.iso.date(), kind: z.literal("date") }),
  z.strictObject({
    kind: z.literal("amount"),
    minor: z.int().min(-MAX_MINOR).max(MAX_MINOR),
    unit: labelSchema,
  }),
]);

const pick = z.strictObject({ cell: idSchema, chip: idSchema });
const sum = z.strictObject({ add: z.array(idSchema).min(1), subtract: z.array(idSchema) });

const cell = z.union([
  pick,
  z.strictObject({ given: valueSchema }),
  z.strictObject({ cell: idSchema, sum }),
]);

export const tableKey = z
  .strictObject({
    chips: uniqueIdsSchema(
      z.union([
        z.strictObject({ fact: idSchema, id: idSchema }),
        z.strictObject({ id: idSchema, label: labelSchema }),
      ]),
      { min: 2 },
    ),
    columns: uniqueIdsSchema(
      z.strictObject({
        header: z.union([pick, z.strictObject({ given: labelSchema })]),
        id: idSchema,
      }),
      { max: MAX_SIDE, min: 2 },
    ),
    rowOrder: z.enum(["fixed", "any"]),
    rows: uniqueIdsSchema(z.strictObject({ cells: z.record(idSchema, cell), id: idSchema }), {
      max: MAX_SIDE,
      min: 1,
    }),
    source: z.strictObject({
      facts: uniqueIdsSchema(
        z.strictObject({ id: idSchema, label: z.string(), value: valueSchema }),
        { min: 1 },
      ),
      title: z.string(),
    }),
    spreadsheet: z.boolean().optional(),
  })
  .meta({ id: "TableKey" });

const pieceSchema = z
  .strictObject({ id: z.string().optional(), label: z.string(), text: z.string() })
  .meta({ id: "TablePiece" });

const slot = z
  .strictObject({ id: z.string().optional(), text: z.string(), unit: z.string().optional() })
  .meta({ id: "TableSlot" });
export const tableView = z
  .strictObject({
    arrangement: z.enum(["list", "pairs", "bills", "receipt"]),
    extras: z.array(pieceSchema),
    facts: z.array(pieceSchema),
    grid: z.array(z.array(slot)),
    spreadsheet: z.boolean(),
    title: z.string(),
  })
  .meta({ id: "TableView" });
export type TableView = z.infer<typeof tableView>;
export type TableKey = z.infer<typeof tableKey>;
type Value = z.infer<typeof valueSchema>;
type Column = TableKey["columns"][number];
type Row = TableKey["rows"][number];

function display(value: Value, language: string, bare = false) {
  switch (value.kind) {
    case "date":
      return new Intl.DateTimeFormat(getFormattingLocale(language), {
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
        year: "2-digit",
      }).format(new Date(value.day));
    case "label":
      return value.text;
    case "amount":
      return `${bare ? "" : `${value.unit} `}${getNumberFormatter(language, { maximumFractionDigits: 2, minimumFractionDigits: !bare && value.minor % SCALE === 0 ? 0 : 2 }).format(value.minor / SCALE)}`;
    default:
      return value satisfies never;
  }
}

function signature(value: Value) {
  switch (value.kind) {
    case "amount":
      return JSON.stringify([value.kind, value.unit, value.minor]);
    case "label":
      return JSON.stringify([value.kind, value.text.trim().normalize()]);
    case "date":
      return JSON.stringify([value.kind, value.day]);
    default:
      return value satisfies never;
  }
}

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) {
    return [items];
  }

  return items.flatMap((item, i) =>
    permutations(items.toSpliced(i, 1)).map((rest) => [item, ...rest]),
  );
}

function total(fields: TableKey, formula: z.infer<typeof sum>) {
  const ids = [...formula.add, ...formula.subtract];

  const amounts = ids
    .map((id) => fields.source.facts.find((fact) => fact.id === id)?.value)
    .filter((amount) => amount?.kind === "amount");

  const unit = amounts[0]?.unit;

  if (
    !unit ||
    amounts.length !== ids.length ||
    ids.length < 2 ||
    new Set(ids).size !== ids.length ||
    amounts.some((amount) => amount.unit !== unit)
  ) {
    return null;
  }

  const minor = amounts.reduce(
    (acc, amount, i) => acc + (i < formula.add.length ? amount.minor : -amount.minor),
    0,
  );

  return minor >= 0 && minor <= MAX_MINOR ? { minor, unit } : null;
}

function matrix(columns: Column[], rows: Row[]) {
  return [
    columns.map((entry) => entry.header),
    ...rows.map((rowIndex) => columns.map((entry) => rowIndex.cells[entry.id])),
  ];
}

function arrangement({ source, chips }: TableKey, calculated: boolean): TableView["arrangement"] {
  const { facts, title } = source;

  if (calculated && chips.length <= MAX_SIDE) {
    return "bills";
  }

  if (facts.length % 2 === 0 && facts.every((fact, i) => i % 2 === 0 || !fact.label)) {
    return "pairs";
  }

  if (
    title &&
    facts[0]?.label &&
    facts[0].value.kind === "date" &&
    !facts[1]?.label &&
    facts[1]?.value.kind === "date" &&
    facts.some((fact) => fact.value.kind === "amount")
  ) {
    return "receipt";
  }

  return "list";
}

function unitInHeader(value: Value, columns: Column[]) {
  return (
    value.kind === "amount" &&
    columns.some((col) => "given" in col.header && col.header.given.includes(value.unit))
  );
}

export function tableLayout(fields: TableKey, language = "en") {
  const { columns, rows, source, chips } = fields;

  const facts = source.facts.map((fact) => ({
    ...fact,
    chip: chips.find((entry) => "fact" in entry && entry.fact === fact.id),
  }));

  const extras = chips.filter((entry) => "label" in entry);

  const pieces = [
    ...facts.flatMap((fact) => (fact.chip ? [{ chip: fact.chip.id, value: fact.value }] : [])),
    ...extras.map((entry) => ({
      chip: entry.id,
      value: { kind: "label" as const, text: entry.label },
    })),
  ].map((item, i) => ({ ...item, id: `p${i}`, key: signature(item.value) }));

  const piece = (id: string) => pieces.find((item) => item.chip === id);
  const grid = matrix(columns, rows);
  const movable = columns.every((column) => "cell" in column.header);
  const cells = grid.flat().filter((entry) => entry !== undefined && "cell" in entry);
  const sums = cells.filter((entry) => "sum" in entry);
  const calculation = sums[0] && total(fields, sums[0].sum);

  if (
    pieces.length !== chips.length ||
    rows.some((rowIndex) => Object.keys(rowIndex.cells).length !== columns.length) ||
    grid.flat().includes(undefined) ||
    new Set(cells.map((entry) => entry.cell)).size !== cells.length ||
    cells.length === 0 ||
    sums.length > 1 ||
    (sums.length > 0 && (!calculation || fields.rowOrder !== "fixed")) ||
    columns.some((entry) => "cell" in entry.header !== movable)
  ) {
    return null;
  }

  const picks = cells.filter((entry) => "chip" in entry);
  const targets = picks.map((entry) => piece(entry.chip));

  if (picks.length === 0 || targets.includes(undefined) || new Set(targets).size !== picks.length) {
    return null;
  }

  const style = arrangement(fields, Boolean(calculation));

  const view: TableView = {
    arrangement: style,
    extras: extras.map((entry) => ({ id: piece(entry.id)?.id, label: "", text: entry.label })),
    facts: facts.map((fact) => ({
      ...(fact.chip && { id: piece(fact.chip.id)?.id }),
      label: fact.label,
      text: display(fact.value, language, style === "receipt" && unitInHeader(fact.value, columns)),
    })),
    grid: grid.map((row, rowIndex) =>
      row.map((entry, i) => {
        if (!entry) {
          return { text: "" };
        }

        if ("given" in entry) {
          return {
            text: typeof entry.given === "string" ? entry.given : display(entry.given, language),
          };
        }

        return {
          id: `r${rowIndex}c${i}`,
          text: "",
          ...("sum" in entry && calculation && { unit: calculation.unit }),
        };
      }),
    ),
    spreadsheet: fields.spreadsheet ?? false,
    title: source.title,
  };

  const layouts = (movable ? permutations(columns) : [columns]).flatMap((cols) =>
    (fields.rowOrder === "any" ? permutations(rows) : [rows]).flatMap((records) => {
      const candidate = matrix(cols, records).flat();
      const pairs: Record<string, string> = {};

      for (const [i, entry] of grid.flat().entries()) {
        const other = candidate[i];

        if (!entry || !other) {
          return [];
        }

        if ("given" in entry) {
          if (!("given" in other) || JSON.stringify(entry.given) !== JSON.stringify(other.given)) {
            return [];
          }
        } else {
          if ("given" in other || "sum" in entry !== "sum" in other) {
            return [];
          }

          const id = view.grid.flat()[i]?.id;

          if (!id) {
            return [];
          }

          pairs[id] = "chip" in other ? (piece(other.chip)?.id ?? "") : String(calculation?.minor);
        }
      }

      return [pairs];
    }),
  );

  const visibleAmounts = [
    ...source.facts.map((fact) => fact.value),
    ...grid.flat().flatMap((entry) => (entry && "given" in entry ? [entry.given] : [])),
  ];

  const showsTotal =
    calculation &&
    visibleAmounts.some(
      (item) =>
        typeof item !== "string" && item.kind === "amount" && item.minor === calculation.minor,
    );

  return { calculation, layouts, pieces, showsTotal, view };
}

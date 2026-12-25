import {
  getNumberFormatter,
  parseLocalizedNumber,
  readLocalizedNumber,
} from "@zoonk/utils/localized-number";
import { z } from "zod";
import { type ActivityAnswer } from "../activity-answer-schema";
import { defineActivityTemplate } from "../define-activity-template";
import { issue } from "./_utils/template-helpers";
import { MAX_MINOR, SCALE, type TableView, tableKey, tableLayout, tableView } from "./table-layout";

type Layout = NonNullable<ReturnType<typeof tableLayout>>;
type Pairs = Record<string, string>;

export function tableAmountText(value: string | undefined, locale: string) {
  return value === undefined
    ? ""
    : getNumberFormatter(locale, { maximumFractionDigits: 2, useGrouping: false }).format(
        Number(value) / SCALE,
      );
}

const AMOUNT_FRACTION_DIGITS = 2;

/** The amount a learner typed, thousands marks included, in hundredths; undefined until it reads as one. */
export function readTableAmount(text: string, locale: string): string | undefined {
  const amount = readLocalizedNumber({ locale, text });

  if (!amount || amount.fractionDigits > AMOUNT_FRACTION_DIGITS) {
    return undefined;
  }

  const minor = Math.round(amount.value * SCALE);
  return Math.abs(minor) <= MAX_MINOR ? String(minor) : undefined;
}

export function visibleTable(fields: z.infer<typeof tableKey> | TableView, language: string) {
  return "grid" in fields ? fields : tableLayout(fields, language)?.view;
}

export function firstTableCorrection(
  fields: z.infer<typeof tableKey> | TableView,
  language: string,
  actual: Pairs,
  expected: Pairs,
) {
  const view = visibleTable(fields, language);

  if (!view) {
    return null;
  }

  const first = view.grid.flat().find((cell) => cell.id && actual[cell.id] !== expected[cell.id]);

  if (!first?.id || first.unit) {
    return null;
  }

  const { id } = first;
  const pieces = [...view.facts, ...view.extras];
  const picked = pieces.find((item) => item.id === actual[id]);
  const right = pieces.find((item) => item.id === expected[id]);
  return picked && right ? `${picked.text} → ${right.text}` : null;
}

function complete(view: TableView, answer: ActivityAnswer) {
  if (answer.kind !== "assignment") {
    return false;
  }

  const slots = view.grid.flat().filter((slot) => slot.id);
  const ids = new Set([...view.facts, ...view.extras].map((slot) => slot.id).filter(Boolean));

  return (
    slots.length === Object.keys(answer.pairs).length &&
    slots.every((slot) => {
      const choice = slot.id && answer.pairs[slot.id];

      return (
        choice !== undefined &&
        (slot.unit
          ? String(Number(choice)) === choice &&
            Number.isInteger(Number(choice)) &&
            Math.abs(Number(choice)) <= MAX_MINOR
          : ids.delete(choice))
      );
    })
  );
}

function nearest({ layouts, pieces }: Layout, submitted: Pairs) {
  const key = (id: string) => pieces.find((piece) => piece.id === id)?.key ?? id;

  function score(pairs: Pairs) {
    const matches = Object.keys(pairs).filter(
      (id) => submitted[id] !== undefined && key(submitted[id]) === key(pairs[id] ?? ""),
    );

    return { headers: matches.filter((id) => id.startsWith("r0")).length, matches, pairs };
  }

  const best = layouts
    .map((layout) => score(layout))
    .toSorted((a, b) => b.matches.length - a.matches.length || b.headers - a.headers)[0];

  if (!best) {
    return null;
  }

  const used = new Set(best.matches.map((id) => submitted[id]));

  const pairs = Object.fromEntries(
    Object.entries(best.pairs).map(([id, target]) => {
      if (best.matches.includes(id)) {
        return [id, submitted[id] ?? target];
      }

      const available = pieces.find((piece) => piece.key === key(target) && !used.has(piece.id));

      if (available) {
        used.add(available.id);
      }

      return [id, available?.id ?? target];
    }),
  );

  return { kind: "assignment" as const, pairs };
}

function problem(layout: Layout | null) {
  if (!layout) {
    return "Use unique cells and pieces, fill each column, and calculate at most one nonnegative amount from distinct facts in a single unit with fixed rows.";
  }

  const { pieces, showsTotal, layouts } = layout;

  const targets = Object.values(layouts[0] ?? {}).flatMap((id) =>
    pieces.filter((piece) => piece.id === id),
  );

  const kinds = targets.map((target) => target.value.kind);

  if (
    kinds.some(
      (kind) =>
        new Set(pieces.filter((piece) => piece.value.kind === kind).map((piece) => piece.key))
          .size < 2,
    )
  ) {
    return "Give every placement at least two distinct choices of the same kind.";
  }

  if (
    new Set(kinds).size === kinds.length &&
    pieces.filter((piece) => !targets.some((target) => target.key === piece.key)).length < 2
  ) {
    return "Include two plausible spare pieces when kind alone would settle each placement.";
  }

  if (
    layouts.some((pairs) =>
      Object.values(pairs)
        .filter((id) => id.startsWith("p"))
        .every((id, i) => pieces[i]?.key === pieces.find((piece) => piece.id === id)?.key),
    )
  ) {
    return "Shuffle the facts and extra labels so screen order cannot solve the placements.";
  }

  if (showsTotal) {
    return "Keep the calculated amount off the screen.";
  }

  return null;
}

export const fillTableTemplate = defineActivityTemplate({
  checks: ["interaction"],
  cueProblem: ({ fields, lines, locale, prompt }) => {
    if ("grid" in fields) {
      return null;
    }

    const layout = tableLayout(fields, locale);

    if (!layout?.calculation) {
      return null;
    }

    const { calculation, view } = layout;

    const shown = [
      ...lines,
      prompt,
      view.title,
      ...view.facts.flatMap((fact) => [fact.label, fact.text]),
      ...view.extras.map((slot) => slot.text),
      ...view.grid.flat().map((slot) => slot.text),
    ];

    return shown.some((line) =>
      line
        .match(/[-+]?\d+(?:[.,]\d+)*/gu)
        ?.some((text) => parseLocalizedNumber({ locale, text }) === calculation.minor / SCALE),
    )
      ? "Keep the calculated amount out of the instructions and table."
      : null;
  },
  description:
    "Enter records into a real table from a short fictional slip. Pick visible dates, amounts and labels, optionally calculate one missing amount. For reading an existing table use categorize. Use sheet for dividing a total many ways.",
  expected: (fields, submitted) => {
    if ("grid" in fields) {
      return null;
    }

    const layout = tableLayout(fields);

    return layout && (!submitted || complete(layout.view, submitted))
      ? nearest(layout, submitted?.kind === "assignment" ? submitted.pairs : {})
      : null;
  },
  fields: z.union([tableView, tableKey]),
  id: "fillTable",
  needsData: false,
  presentation: {
    exercise:
      "Tap a gap then a piece. Give 2–3 columns and 1–3 rows keyed by column id. Give all headers unless placing them is the skill. Only spreadsheets have coordinates. Facts appear in source order, one chip per selectable fact, then extra labels below. Leave reference facts without chips. Supply at least two distinct choices per kind and two spare pieces when each placement has a different kind. Make reading order fail. Amounts are hundredths with a unit, dates ISO. Type only one new amount, a sum of distinct same-unit facts with fixed rows. The result must be zero or positive. For a shortfall, label the gap clearly and subtract the smaller amount from the larger. Never print that result. Only allow any row order for interchangeable complete records.",
    result:
      "Marks every editable cell against the closest valid arrangement. Explain the rule behind the entries, true for any attempt. Retry keeps correct cells.",
  },
  readAnswer: (fields, answer) => {
    const view = visibleTable(fields, "en");
    return view && complete(view, answer) ? undefined : null;
  },
  requiresPractice: true,
  verify: (fields) => {
    const error = problem("grid" in fields ? null : tableLayout(fields));
    return error ? [issue("inconsistentFields", "fields", error)] : [];
  },
  writtenFields: tableKey,
});

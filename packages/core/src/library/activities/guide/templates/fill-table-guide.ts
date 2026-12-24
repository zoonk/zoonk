import { SCALE, type TableView, tableLayout } from "../../templates/table-layout";
import { type GuideBlock, type GuideTurn } from "../guide-contract";
import {
  type GuideBuilder,
  askedCell,
  finish,
  numberNear,
  offer,
  pick,
  table,
} from "../guide-turns";

type Pairs = Record<string, string>;

/** What the learner copies from. A name written under its amount goes on the amount's line. */
function slip({ arrangement, facts }: TableView): GuideBlock[] {
  const lines =
    arrangement === "pairs"
      ? facts.flatMap(({ label, text }, index) =>
          index % 2 === 0
            ? [{ label: [label, facts[index + 1]?.text].filter(Boolean).join(" · "), value: text }]
            : [],
        )
      : facts.map(({ label, text }) => ({ label, value: text }));

  return lines.length === 0
    ? []
    : [{ facts: lines.map((line) => ({ ...line, state: "plain" })), kind: "facts" }];
}

function sheet(
  { grid, title }: TableView,
  { asked, known }: { asked: string | null; known: Pairs },
): GuideBlock[] {
  const [heads = [], ...rows] = grid;

  return [
    table(
      heads.map((head) => (head.id ? (known[head.id] ?? "") : head.text)),
      rows.map((row, index) =>
        row.map((slot, column) =>
          askedCell({
            id: slot.id ?? `${index}:${column}`,
            isAsked: slot.id !== null && slot.id === asked,
            text: slot.id ? (known[slot.id] ?? null) : slot.text,
          }),
        ),
      ),
      title || null,
    ),
  ];
}

export const fillTableGuide: GuideBuilder<"fillTable"> = ({
  content,
  format,
  language,
  order,
  words,
}) => {
  const layout = "grid" in content.fields ? null : tableLayout(content.fields, language);
  const answers = layout?.layouts[0];

  if (!layout || !answers) {
    return { turns: [] };
  }

  const { calculation, layouts, pieces, view } = layout;

  const factLines = new Map(
    view.facts.flatMap(({ id, label, text }) => (id && label ? [[id, `${label}: ${text}`]] : [])),
  );

  const shown = new Map(
    [...view.facts, ...view.extras].flatMap(({ id, text }) => (id ? [[id, text]] : [])),
  );

  const total = calculation && calculation.minor / SCALE;
  const slots = view.grid.flat().flatMap((slot) => (slot.id ? [{ ...slot, id: slot.id }] : []));

  const wordsFor = (slot: (typeof slots)[number]) =>
    slot.unit ? format(total ?? 0, slot.unit) : (shown.get(answers[slot.id] ?? "") ?? "");

  const known = (count: number): Pairs =>
    Object.fromEntries(slots.slice(0, count).map((slot) => [slot.id, wordsFor(slot)]));

  const turns = slots.map((slot, index): GuideTurn => {
    const scene = [...slip(view), ...sheet(view, { asked: slot.id, known: known(index) })];
    const filled = [...slip(view), ...sheet(view, { asked: slot.id, known: known(index + 1) })];
    const right = pieces.find((piece) => piece.id === answers[slot.id]);
    const shared = { ask: words.goesHere, id: `cell:${slot.id}`, scene, tell: null };

    if (slot.unit || !right) {
      return {
        ...shared,
        move: {
          accepts: numberNear(total ?? 0),
          after: filled,
          kind: "type",
          label: words.goesHere,
          line: null,
          miss: null,
          unit: slot.unit ?? null,
        },
      };
    }

    // With rows in any order, another row's piece could be right here too, so it's never offered.
    const fitting = new Set(
      layouts
        .filter((pairs) => slots.slice(0, index).every(({ id }) => pairs[id] === answers[id]))
        .map((pairs) => pieces.find((piece) => piece.id === pairs[slot.id])?.key),
    );

    const others = pieces.filter(
      (piece) => piece.value.kind === right.value.kind && !fitting.has(piece.key),
    );

    return {
      ...shared,
      move: pick(
        offer(right, others, { order }).map((piece) => ({
          id: piece.id,
          isCorrect: piece === right,
          line: piece === right ? null : (factLines.get(piece.id) ?? null),
          scene: piece === right ? filled : null,
          text: shown.get(piece.id) ?? "",
        })),
      ),
    };
  });

  return {
    opening: [...slip(view), ...sheet(view, { asked: null, known: {} })],
    turns: [...turns, finish(content, sheet(view, { asked: null, known: known(slots.length) }))],
  };
};

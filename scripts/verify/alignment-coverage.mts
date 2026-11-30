import { type AlignmentFinding, type CaptureElement } from "./alignment-capture.mts";
import {
  type Context,
  type Group,
  drawn,
  finding,
  notMeasured,
  rowName,
  sectionTextName,
  tenths,
} from "./alignment-geometry.mts";

// At section type sizes, the first glyph's side bearing can add a point to the ink's start.
const SECTION_START_TOLERANCE = 2;

function sectionTextFinding(context: Context, section: CaptureElement): AlignmentFinding[] {
  if (section.ink === "not measured") {
    return [
      finding(context, {
        detail: sectionTextName(section),
        level: "not-measured",
        message: "a section text's drawing wasn't measured",
        piece: section.piece,
        rule: "ink",
      }),
    ];
  }

  const ink = drawn(section);
  const [start] = section.column ?? [];

  if (!ink || start === undefined || Math.abs(ink.left - start) <= SECTION_START_TOLERANCE) {
    return [];
  }

  return [
    finding(context, {
      detail: `${sectionTextName(section)} starts at ${tenths(ink.left)}, the column starts at ${tenths(start)}`,
      level: "fail",
      measured: Math.abs(ink.left - start),
      message: "section text doesn't start on its list column",
      piece: section.piece,
      rule: "label-start",
    }),
  ];
}

export function sectionTextLeads(context: Context): AlignmentFinding[] {
  return context.capture.elements
    .filter((element) => element.part === "section-text")
    .flatMap((element) => sectionTextFinding(context, element));
}

export function captureCoverageLeads(context: Context): AlignmentFinding[] {
  const { capture } = context;
  const unreported = capture.elements.filter((element) => element.piece === "unreported");
  const count = capture.measured?.notMeasured ?? 0;

  if (unreported.length === 0 && count === 0) {
    return [];
  }

  const locations = unreported.map(
    ({ bounds, id, name, part, text }) =>
      `${text ?? name ?? `${part} ${id}`} at (${bounds[0]}, ${bounds[1]})`,
  );

  return [
    finding(context, {
      detail: [count > 0 ? `${count} unmeasured in the capture summary` : "", ...locations]
        .filter(Boolean)
        .join("; "),
      level: "not-measured",
      message: "the capture couldn't measure rows or parts",
      piece: "page",
      rule: "capture-coverage",
    }),
  ];
}

/** Rows side by side (a grid, two columns) aren't one stack, which start, end and gap assume. */
export function isOneStack({ rows }: Group) {
  return rows.every((row, index) => {
    const next = rows[index + 1];
    return !next || next.bounds[1] >= row.bounds[1] + row.bounds[3] / 2;
  });
}

const LABELLED = ["label-start", "line", "type"];
const STACKED = ["end-edge", "gap", "label-start", "lead-start", "mark-axis"];

export function coverageLeads(
  context: Context,
  read: Group,
  relations: Set<string>,
): AlignmentFinding[] {
  const { parts, rows } = read;

  if (rows.length === 0) {
    return [
      notMeasured(
        context,
        read,
        "rows",
        "no rows the read could find",
        "the group draws, but nothing in it matched its rows",
      ),
    ];
  }

  const label = (row: CaptureElement) =>
    parts.find((part) => part.row === row.id && part.part === "label" && Array.isArray(part.ink));

  const unlabelled = [...LABELLED].some((relation) => relations.has(relation))
    ? rows.filter((row) => !label(row))
    : [];

  const unread = parts.filter(
    (part) => part.part !== "section-text" && part.ink === "not measured",
  );

  const reasons = [...Map.groupBy(read.unreadable, (area) => area.reason ?? "no reason given")].map(
    ([reason, areas]) => `${areas.length} ${areas.length === 1 ? "area" : "areas"}: ${reason}`,
  );

  const stackless = !isOneStack(read) && STACKED.some((relation) => relations.has(relation));

  return [
    ...(unlabelled.length > 0
      ? [
          notMeasured(
            context,
            read,
            "label",
            "a row's label wasn't found",
            unlabelled.map((row) => rowName(read, row.id)).join(", "),
          ),
        ]
      : []),
    ...(unread.length > 0
      ? [
          notMeasured(
            context,
            read,
            "ink",
            "a part's drawing wasn't measured",
            unread.map((part) => `the ${part.part} of ${rowName(read, part.row)}`).join(", "),
          ),
        ]
      : []),
    ...(reasons.length > 0
      ? [
          notMeasured(
            context,
            read,
            "unreadable",
            "an area of it the platform couldn't read",
            reasons.join("; "),
          ),
        ]
      : []),
    ...(stackless
      ? [
          notMeasured(
            context,
            read,
            "stack",
            "its rows aren't one stack, which start, end and gap assume",
            `${rows.length} rows side by side`,
          ),
        ]
      : []),
  ];
}

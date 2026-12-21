import { type AlignmentFinding, type CaptureElement } from "./alignment-capture.mts";
import { type Context, finding } from "./alignment-geometry.mts";

/** A separator between two items: a middle dot, a bullet, a spaced dash, a slash or a bar. */
const SEPARATORS = new Set(["·", "•", "-", "–", "—", "/", "|"]);

/** A word has a letter or a digit, so a dot, a dash or an arrow between words isn't one. */
function wordsOf(line: string) {
  return line.split(/\s+/u).filter((word) => /[\p{L}\p{N}]/u.test(word));
}

function texts(context: Context): CaptureElement[] {
  return context.capture.elements.filter((element) => element.part === "text" && element.lineTexts);
}

export function missesLines(rule: string, text: CaptureElement) {
  return !text.lineTexts || (rule === "centered-lines" && !text.align);
}

/** A line never ends with a separator. */
function lineEndLeads(context: Context): AlignmentFinding[] {
  return texts(context).flatMap((text) => {
    if (!text.textRole || (text.lineTexts?.length ?? 0) < 2) {
      return [];
    }

    const ends = (text.lineTexts ?? []).flatMap((line, index) => {
      const last = line.trim().split(/\s+/u).at(-1) ?? "";

      return SEPARATORS.has(last) && wordsOf(line).length > 0
        ? [`line ${index + 1} ends with "${last}"`]
        : [];
    });

    return ends.length > 0
      ? [
          finding(context, {
            detail: `${text.name ?? text.id}: ${ends.join("; ")}`,
            level: "fail",
            measured: ends.length,
            message: "a line ends with a separator",
            piece: "page",
            rule: "line-end",
          }),
        ]
      : [];
  });
}

/** A last line at least this share of the widest line's width is balanced, not a lone word. */
const BALANCED_LAST_LINE = 0.5;

/**
 * A wrapped title, facts line or button label never leaves one word alone on a short last line,
 * unless the word is too wide to share a line with the one before it, where no wrap could do
 * better. A last line at least half as wide as the widest is a balanced wrap (`text-balance`), not
 * a lone word.
 */
function loneWordLeads(context: Context): AlignmentFinding[] {
  return texts(context).flatMap((text) => {
    const lines = text.lineTexts ?? [];
    const last = wordsOf(lines.at(-1) ?? "");
    const word = last[0] ?? "";

    if (
      !text.textRole ||
      lines.length < 2 ||
      last.length !== 1 ||
      text.loneWordRoom === false ||
      (text.lastLineShare ?? 0) >= BALANCED_LAST_LINE ||
      wordsOf(lines.slice(0, -1).at(-1) ?? "").length < 2
    ) {
      return [];
    }

    return [
      finding(context, {
        detail: `${text.name ?? text.id}: "${word}" alone on its last line`,
        level: "fail",
        message: `a wrapped ${text.textRole === "facts" ? "facts line" : text.textRole} leaves one word alone`,
        piece: "page",
        rule: "lone-word",
      }),
    ];
  });
}

/**
 * Narrower than this, a screen lays out one column: the app's frame and the public site switch to
 * their laptop layout at 64rem.
 */
const ONE_COLUMN_WIDTH = 1024;

/** A text at least this share of the screen's width runs across its column, not in a narrow form or card. */
const FULL_WIDTH = 0.6;

/** Whether another text or control shares the text's band of the screen: a tile in a grid, a cell in a row. */
function beside(text: CaptureElement, elements: CaptureElement[]) {
  const [x, y, width, height] = text.bounds;

  return elements.some((other) => {
    const [left, top, across, down] = other.bounds;

    return (
      other !== text &&
      (other.part === "text" || other.part === "control") &&
      (other.surface ?? "page") === (text.surface ?? "page") &&
      top < y + height &&
      y < top + down &&
      (left + across <= x || x + width <= left)
    );
  });
}

/**
 * In a one-column layout, a text that wraps is left-aligned: centered lines start and end in a
 * different place each, ragged on both sides, so the eye hunts for every line's start. What stays
 * centered: a button's label, a dialog's or a sheet's text, a single line (a readout, an empty
 * state's title), a text in a narrow form or card, a text with another beside it (a tile in a
 * grid) and a story's stage, a screen built centered under its one object. A laptop's hero may
 * center.
 *
 * So may a title in the app, at any width: it is a few balanced words under its mark (a login's
 * logo, a missing page's buddy, a story's object), and a narrower phone or a longer language only
 * gives the same title a second line. Whether a title is centered at all is craft E9's to judge by
 * eye. A public page's headline is a poster's, two big lines and the line under them, centered over their picture; any other
 * text there starts on the edge in one column.
 */
function centeredLeads(context: Context): AlignmentFinding[] {
  const { elements } = context.capture;
  const { width } = context.capture.configuration;

  if (width >= ONE_COLUMN_WIDTH) {
    return [];
  }

  return texts(context).flatMap((text) => {
    const lines = text.lineTexts?.length ?? 0;

    if (
      text.align !== "center" ||
      lines < 2 ||
      text.textRole === "button" ||
      text.stage ||
      (text.textRole === "title" && !context.capture.publicPage) ||
      (text.surface ?? "page") !== "page" ||
      text.bounds[2] < width * FULL_WIDTH ||
      beside(text, elements)
    ) {
      return [];
    }

    return [
      finding(context, {
        detail: `${text.name ?? text.id}: ${lines} centered lines`,
        level: "fail",
        measured: lines,
        message:
          "a text that wraps is centered in a one-column layout: left-align it there; only a laptop layout's hero, a public page's headline with its line and a title in the app may center",
        piece: "page",
        rule: "centered-lines",
      }),
    ];
  });
}

export function wrapLeads(context: Context): AlignmentFinding[] {
  return [...lineEndLeads(context), ...loneWordLeads(context), ...centeredLeads(context)];
}

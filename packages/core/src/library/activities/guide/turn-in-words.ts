import { formatWithUnit } from "@zoonk/utils/math-answer";
import { type ActivityStepContent } from "../activity-templates";
import { GAP } from "../templates/_utils/gap-steps";
import { type GuideBlock, type GuideMove, type GuideTurn } from "./guide-contract";

type Source = { content: ActivityStepContent; language: string };

function pictureAlt(content: ActivityStepContent): string {
  const alt = content.template === "labeledDiagram" ? content.fields.picture.alt : "";
  return content.image?.alt ?? alt;
}

function codeInWords({ lines, values }: Extract<GuideBlock, { kind: "code" }>): string[] {
  return [
    ...lines.map(({ gap, text }) =>
      gap ? `${text.slice(0, gap.at)}${gap.text ?? GAP}${text.slice(gap.at)}` : text,
    ),
    ...values.flatMap(({ name, value }) => (value === null ? [] : [`${name} = ${value}`])),
  ];
}

function blockInWords(block: GuideBlock, { content, language }: Source): string[] {
  switch (block.kind) {
    case "amounts":
      return [...block.bars, ...(block.limit ? [block.limit] : [])].map(
        ({ label, value }) =>
          `${label}: ${formatWithUnit({ locale: language, unit: block.unit, value })}`,
      );
    case "code":
      return codeInWords(block);
    case "facts":
      return block.facts.map(({ label, value }) => `${label}: ${value}`);
    case "passage":
      return [[block.title, block.author].filter(Boolean).join(", "), block.text];
    case "picture":
      return [pictureAlt(content)];
    case "rows":
      return block.rows.map(({ note, text }) => [text ?? GAP, note].filter(Boolean).join(" "));
    case "screen":
      return block.lines;
    case "table":
      return [
        block.title ?? "",
        ...[block.columns, ...block.rows].map((cells) =>
          cells.map(({ state, text }) => text ?? (state === "now" ? GAP : "")).join(" | "),
        ),
      ];
    case "tool":
      return [];
    default:
      return block satisfies never;
  }
}

/** What a turn draws, a line each. A tool's own canvas has no words here. */
export function sceneInWords(turn: GuideTurn, source: Source): string[] {
  return turn.scene
    .flatMap((block) => blockInWords(block, source))
    .map((line) => line.trim())
    .filter(Boolean);
}

/** The answers a turn offers, in the order it offers them. */
export function answersOf(move: GuideMove): { id: string; isCorrect: boolean; text: string }[] {
  if (move.kind === "pick") {
    return move.options;
  }

  return move.kind === "tap" ? move.places : [];
}

import { type ActivityContentFor } from "../../activity-templates";
import { patternEnding } from "../../templates/_utils/language";
import { type GuideBlock, type GuidePartState, type GuideTurn } from "../guide-contract";
import { type GuideBuilder, cell, finish, pick, table } from "../guide-turns";

type Fields = ActivityContentFor<"patternTable">["fields"];
type Line = Fields["rows"][number];

const LINES_SHOWN = 4;

function gloss(word: string, meaning: string | undefined): string {
  return meaning ? `${word} (${meaning})` : word;
}

/** The lines around the one being filled, so a phone shows the pattern and the space together. */
function around(rows: readonly Line[], now: Line | null): readonly Line[] {
  if (!now || rows.length <= LINES_SHOWN) {
    return rows;
  }

  const last = Math.max(rows.indexOf(now) + 1, LINES_SHOWN);
  return rows.slice(last - LINES_SHOWN, last);
}

function answerState({ isFilled, isNow }: { isFilled: boolean; isNow: boolean }): GuidePartState {
  if (isFilled) {
    return "done";
  }

  return isNow ? "now" : "plain";
}

/** `line` is the one the turn is about, which looks the same around it before and after it's filled. */
function pattern(
  fields: Fields,
  filled: ReadonlySet<Line>,
  line: Line | null = null,
): GuideBlock[] {
  const { modelMeaning, modelWord, newMeaning, newWord, rows } = fields;

  return [
    table(
      ["", gloss(modelWord, modelMeaning), gloss(newWord, newMeaning)],
      around(rows, line).map((row) => [
        cell(`${row.label}:label`, gloss(row.label, row.labelMeaning)),
        cell(`${row.label}:model`, row.model),
        cell(
          `${row.label}:answer`,
          row.blank && !filled.has(row) ? null : row.answer,
          answerState({ isFilled: filled.has(row), isNow: row === line }),
        ),
      ]),
    ),
  ];
}

export const patternTableGuide: GuideBuilder<"patternTable"> = ({ content }) => {
  const { fields, prompt } = content;
  const blanks = fields.rows.filter((line) => line.blank);

  return {
    opening: pattern(fields, new Set()),
    turns: [
      ...blanks.map((line, index): GuideTurn => {
        const ending = patternEnding(fields.choices, line.answer) ?? "";
        const stem = line.answer.slice(0, line.answer.length - ending.length);
        const filled = new Set(blanks.slice(0, index));

        return {
          ask: prompt,
          id: `line:${fields.rows.indexOf(line)}`,
          move: pick(
            fields.choices.map((choice) => ({
              id: choice,
              isCorrect: choice === ending,
              scene: choice === ending ? pattern(fields, new Set([...filled, line]), line) : null,
              text: `${stem}${choice}`,
            })),
          ),
          scene: pattern(fields, filled, line),
          tell: null,
        };
      }),
      finish(content, pattern(fields, new Set(blanks))),
    ],
  };
};

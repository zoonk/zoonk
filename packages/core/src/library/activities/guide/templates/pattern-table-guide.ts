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

function answerState(isNow: boolean, isFilled: boolean): GuidePartState {
  if (isNow) {
    return "now";
  }

  return isFilled ? "done" : "plain";
}

function pattern(fields: Fields, filled: ReadonlySet<Line>, now: Line | null): GuideBlock[] {
  const { modelMeaning, modelWord, newMeaning, newWord, rows } = fields;

  return [
    table(
      ["", gloss(modelWord, modelMeaning), gloss(newWord, newMeaning)],
      around(rows, now).map((line) => [
        cell(`${line.label}:label`, gloss(line.label, line.labelMeaning)),
        cell(`${line.label}:model`, line.model),
        cell(
          `${line.label}:answer`,
          line.blank && !filled.has(line) ? null : line.answer,
          answerState(line === now, filled.has(line)),
        ),
      ]),
    ),
  ];
}

export const patternTableGuide: GuideBuilder<"patternTable"> = ({ content }) => {
  const { fields, prompt } = content;
  const blanks = fields.rows.filter((line) => line.blank);

  return {
    opening: pattern(fields, new Set(), null),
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
              scene: choice === ending ? pattern(fields, new Set([...filled, line]), null) : null,
              text: `${stem}${choice}`,
            })),
          ),
          scene: pattern(fields, filled, line),
          tell: null,
        };
      }),
      finish(content, pattern(fields, new Set(blanks), null)),
    ],
  };
};

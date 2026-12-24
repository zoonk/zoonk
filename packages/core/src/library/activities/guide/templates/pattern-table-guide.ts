import { type ActivityContentFor } from "../../activity-templates";
import { patternEnding } from "../../templates/_utils/language";
import { type GuideBlock, type GuideTurn } from "../guide-contract";
import { type GuideBuilder, askedCell, cell, finish, pick, table } from "../guide-turns";

type Fields = ActivityContentFor<"patternTable">["fields"];
type Line = Fields["rows"][number];

const LINES_SHOWN = 4;

/** With fewer gaps than this, filling the first one leaves too little to do. */
const MIN_FOR_EXAMPLE = 3;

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
        askedCell({
          id: `${row.label}:answer`,
          isAsked: row === line,
          text: row.blank && !filled.has(row) ? null : row.answer,
        }),
      ]),
    ),
  ];
}

export const patternTableGuide: GuideBuilder<"patternTable"> = ({ content }) => {
  const { fields, prompt } = content;
  const blanks = fields.rows.filter((line) => line.blank);
  const examples = blanks.length >= MIN_FOR_EXAMPLE ? 1 : 0;
  const endingOf = (line: Line) => patternEnding(fields.choices, line.answer) ?? "";

  return {
    opening: pattern(fields, new Set(blanks.slice(0, examples)), blanks[examples - 1]),
    turns: [
      ...blanks.slice(examples).map((line): GuideTurn => {
        const ending = endingOf(line);
        const stem = line.answer.slice(0, line.answer.length - ending.length);
        const filled = new Set(blanks.slice(0, blanks.indexOf(line)));

        /** The line on the screen that takes this ending, for whoever gave it to another. */
        const ownerOf = (choice: string) => {
          const owner = fields.rows.find(
            (row) => (!row.blank || filled.has(row)) && endingOf(row) === choice,
          );

          return owner ? `${owner.label} → ${owner.answer}` : null;
        };

        return {
          ask: prompt,
          id: `line:${fields.rows.indexOf(line)}`,
          move: pick(
            fields.choices.map((choice) => ({
              id: choice,
              isCorrect: choice === ending,
              line: choice === ending ? null : ownerOf(choice),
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

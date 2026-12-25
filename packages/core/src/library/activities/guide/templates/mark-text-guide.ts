import { type ActivityContentFor } from "../../activity-templates";
import { locatePassages } from "../../excerpt-passages";
import { type GuideBlock, type GuideTurn } from "../guide-contract";
import { type GuideBuilder, finish, tap } from "../guide-turns";

type Fields = ActivityContentFor<"markText">["fields"];

function text(
  { author, excerpt, passages, title }: Fields,
  found: readonly string[],
): GuideBlock[] {
  return [
    {
      author: author ?? null,
      kind: "passage",
      marks: locatePassages(excerpt, passages).map((range) => ({
        ...range,
        state: found.includes(range.id) ? "done" : "plain",
      })),
      text: excerpt,
      title: title ?? null,
    },
  ];
}

export const markTextGuide: GuideBuilder<"markText"> = ({ content, words }) => {
  const { fields, prompt } = content;
  const targets = fields.passages.filter((passage) => passage.target);
  const all = targets.map(({ id }) => id);

  const turn = (id: string, ask: string, asked: readonly string[], done: readonly string[]) =>
    ({
      ask,
      id,
      move: tap(
        fields.passages
          .filter((passage) => !done.includes(passage.id))
          .map((passage) => ({
            id: passage.id,
            isCorrect: asked.includes(passage.id),
            line: asked.includes(passage.id)
              ? (passage.target?.reason ?? null)
              : (passage.miss ?? words.notHere),
            text: passage.text,
          })),
        words.notHere,
        asked.length,
      ),
      scene: text(fields, done),
      tell: null,
    }) satisfies GuideTurn;

  return {
    opening: text(fields, []),
    turns: [
      ...(targets.every(({ target }) => target?.ask)
        ? targets.map(({ id, target }, index) =>
            turn(`find:${id}`, target?.ask ?? prompt, [id], all.slice(0, index)),
          )
        : [turn("find", prompt, all, [])]),
      finish(content, text(fields, all)),
    ],
  };
};

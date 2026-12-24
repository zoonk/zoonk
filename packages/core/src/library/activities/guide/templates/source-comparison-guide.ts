import { type ActivityContentFor } from "../../activity-templates";
import { locatePassages } from "../../excerpt-passages";
import { type GuideBlock, type GuidePartState, type GuideTurn } from "../guide-contract";
import { type GuideBuilder, finish, tap } from "../guide-turns";

type Source = ActivityContentFor<"sourceComparison">["fields"]["sources"][number];

function draw({ author, date, excerpt, passages }: Source, found: GuidePartState): GuideBlock {
  const targets = new Set(passages.filter((passage) => passage.isTarget).map(({ id }) => id));

  return {
    author: date,
    kind: "passage",
    marks: locatePassages(excerpt, passages).map((range) => ({
      ...range,
      state: targets.has(range.id) ? found : "plain",
    })),
    text: excerpt,
    title: author,
  };
}

export const sourceComparisonGuide: GuideBuilder<"sourceComparison"> = ({ content, words }) => {
  const { markPrompt, sources } = content.fields;

  return {
    opening: sources.slice(0, 1).map((source) => draw(source, "plain")),
    turns: [
      ...sources.flatMap((source): GuideTurn[] => {
        const need = source.passages.filter((passage) => passage.isTarget).length;

        return need === 0
          ? []
          : [
              {
                ask: markPrompt,
                id: `source:${source.id}`,
                move: tap(
                  source.passages.map(({ id, isTarget, miss, text }) => ({
                    id,
                    isCorrect: isTarget,
                    line: isTarget ? null : (miss ?? words.notHere),
                    text,
                  })),
                  words.notHere,
                  need,
                ),
                scene: [draw(source, "plain")],
                tell: null,
              },
            ];
      }),
      finish(
        content,
        sources.map((source) => draw(source, "done")),
      ),
    ],
  };
};

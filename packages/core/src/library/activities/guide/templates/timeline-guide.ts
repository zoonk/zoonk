import { type ActivityContentFor } from "../../activity-templates";
import { type GuideTurn } from "../guide-contract";
import { type GuideBuilder, finish, pick, tool } from "../guide-turns";

type Fields = ActivityContentFor<"timeline">["fields"];
type Dated = { label: string; year: number };

/** The closest event from another year: nothing comes before or after one from the same. */
function nearest(placed: readonly Dated[], { year }: Dated): Dated | undefined {
  return placed
    .filter((other) => other.year !== year)
    .toSorted((first, second) => Math.abs(first.year - year) - Math.abs(second.year - year))[0];
}

export const timelineGuide: GuideBuilder<"timeline"> = ({ content, words }) => {
  const { anchors, events } = content.fields;

  const draw = (count: number) => {
    const placed = events.slice(0, count).map(({ label, year }) => ({ label, year }));
    const fields: Fields = { ...content.fields, anchors: [...anchors, ...placed], events: [] };
    return [tool({ explores: true, fields })];
  };

  const turns = events.flatMap((event, index): GuideTurn[] => {
    const reference = nearest([...anchors, ...events.slice(0, index)], event);

    if (!reference) {
      return [];
    }

    return [
      {
        ask: words.beforeOrAfter(reference.label),
        id: `event:${event.id}`,
        move: pick([
          {
            id: "before",
            isCorrect: event.year < reference.year,
            scene: event.year < reference.year ? draw(index + 1) : null,
            text: words.before,
          },
          {
            id: "after",
            isCorrect: event.year > reference.year,
            scene: event.year > reference.year ? draw(index + 1) : null,
            text: words.after,
          },
        ]),
        scene: draw(index),
        tell: event.label,
      },
    ];
  });

  return { opening: draw(0), turns: [...turns, finish(content, draw(events.length))] };
};

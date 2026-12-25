import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock, type GuideTurn } from "../guide-contract";
import {
  type GuideBuilder,
  type GuideInput,
  askedCell,
  cell,
  finish,
  pick,
  table,
} from "../guide-turns";

type Fields = ActivityContentFor<"beforeAfter">["fields"];

function facts(
  { after, before }: Fields,
  { asked, isRevealed }: { asked: string | undefined; isRevealed: boolean },
  format: GuideInput<"beforeAfter">["format"],
): GuideBlock[] {
  return [
    table(
      ["", before.label, after.label],
      before.facts.map((fact, index) => {
        const later = after.facts[index];
        const isAsked = fact.id === asked;

        return [
          cell(`${fact.id}:name`, fact.label),
          cell(`${fact.id}:before`, format(fact.value, fact.unit), "plain", true),
          askedCell({
            id: `${fact.id}:after`,
            isAsked,
            isNumber: true,
            text: isRevealed && later ? format(later.value, later.unit) : null,
          }),
        ];
      }),
    ),
  ];
}

export const beforeAfterGuide: GuideBuilder<"beforeAfter"> = ({ content, format, words }) => {
  const { check, fields } = content;
  const asked = ("output" in check && check.output) || fields.before.facts[0]?.id;
  const before = fields.before.facts.find((fact) => fact.id === asked)?.value ?? 0;
  const after = fields.after.facts.find((fact) => fact.id === asked)?.value ?? 0;
  const hidden = facts(fields, { asked, isRevealed: false }, format);
  const shown = facts(fields, { asked, isRevealed: true }, format);

  const guess: GuideTurn = {
    ask: words.upOrDown,
    id: "guess",
    move: pick([
      { id: "up", isCorrect: after > before, scene: shown, text: words.goesUp },
      { id: "down", isCorrect: after < before, scene: shown, text: words.goesDown },
    ]),
    scene: hidden,
    tell: fields.change,
  };

  return { opening: hidden, turns: [...(after === before ? [] : [guess]), finish(content, shown)] };
};

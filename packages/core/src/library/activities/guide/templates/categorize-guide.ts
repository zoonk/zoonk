import { type ActivityContentFor } from "../../activity-templates";
import { type GuideBlock, type GuidePartState } from "../guide-contract";
import { type GuideBuilder, finish, passage, pick } from "../guide-turns";

type Fields = ActivityContentFor<"categorize">["fields"];
type Evidence = NonNullable<Fields["example"]>;
type Amounts = NonNullable<Evidence["amounts"]>;

function drawFacts({ clue, facts = [] }: Evidence, lit: GuidePartState): GuideBlock {
  return {
    facts: facts.map((fact) => ({ ...fact, state: fact.label === clue ? lit : "plain" })),
    kind: "facts",
  };
}

function drawAmounts({ bars, limit, unit }: Amounts, lit: GuidePartState): GuideBlock {
  const settles = (value: number) =>
    limit.side === "over" ? value > limit.value : value < limit.value;

  return {
    bars: bars.map((bar) => ({ ...bar, state: settles(bar.value) ? lit : "plain" })),
    kind: "amounts",
    limit: { label: limit.label, value: limit.value },
    unit: unit ?? null,
  };
}

/** What a case is judged by. Once it's answered, what settles it is lit. */
function drawEvidence(
  evidence: Evidence,
  { excerpt, excerptTitle }: Fields,
  isAnswered: boolean,
): GuideBlock[] {
  const { amounts, clue, facts, quote } = evidence;
  const lit: GuidePartState = isAnswered ? "now" : "plain";
  const settling = { id: "clue", state: lit, words: clue };

  return [
    excerpt && passage({ text: excerpt, title: excerptTitle }, [settling]),
    quote && passage(quote, [{ id: "mark", state: "now", words: quote.mark }, settling]),
    facts && drawFacts(evidence, lit),
    amounts && drawAmounts(amounts, lit),
  ].filter((block) => typeof block === "object");
}

/** Every case under its answer, by the short name each one has. */
function sorted({ groups, items }: Fields): GuideBlock[] {
  const columns = groups.map((group) => items.filter((item) => item.groupId === group.id));
  const height = Math.max(...columns.map((column) => column.length));

  if (items.some((item) => !item.name)) {
    return [];
  }

  return [
    {
      columns: groups.map(({ id, label }) => ({ id, state: "plain", text: label })),
      id: "sorted",
      isCode: false,
      kind: "table",
      rows: Array.from({ length: height }, (_, index) =>
        columns.map((column, place) => ({
          id: column[index]?.id ?? `${groups[place]?.id ?? place}:${index}`,
          isNumber: false,
          state: column[index] ? "done" : "plain",
          text: column[index]?.name ?? "",
        })),
      ),
      state: "plain",
      title: null,
    },
  ];
}

export const categorizeGuide: GuideBuilder<"categorize"> = ({ content, words }) => {
  const { example, groups, items } = content.fields;
  const picture: GuideBlock[] = content.image ? [{ kind: "picture" }] : [];

  const draw = (evidence: Evidence, isAnswered: boolean) => [
    ...picture,
    ...drawEvidence(evidence, content.fields, isAnswered),
  ];

  return {
    opening: draw(example ?? {}, true),
    turns: [
      ...items.map((item) => ({
        // One written to be sorted whole names the sorting, which no single case answers.
        ask: example ? content.prompt : words.whichIsRight,
        id: `case:${item.id}`,
        move: pick(
          groups.map(({ id, label }) => ({
            id,
            isCorrect: id === item.groupId,
            line: item.misses?.find((miss) => miss.groupId === id)?.text ?? item.why,
            scene: draw(item, true),
            text: label,
          })),
        ),
        scene: draw(item, false),
        tell: item.text,
      })),
      finish(content, sorted(content.fields)),
    ],
  };
};

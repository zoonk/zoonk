import { type ActivityContentFor } from "../../activities/activity-templates";
import { words } from "../../activities/templates/_utils/practice-words";

type Fields = ActivityContentFor<"categorize">["fields"];
type Case = Fields["items"][number];
type Evidence = NonNullable<Fields["example"]>;

const DRAWINGS = ["amounts", "facts", "quote"] as const;

/** Shorter answers ("Yes", "Sim") are in too many sentences to say one gives itself away. */
const TELLING_CHARACTERS = 5;

function drawingOf(evidence: Evidence): string {
  return DRAWINGS.filter((name) => evidence[name]).join(" and ");
}

function labelsOf({ facts = [] }: Evidence): string {
  return facts.map(({ label }) => label).join(", ");
}

function countIn(text: string, part: string): number {
  return text.split(part).length - 1;
}

function clueProblem({ clue, facts = [], quote }: Evidence, excerpt = "") {
  if (!clue) {
    return facts.length > 0 && "Set `clue` to the label of the fact that settles it.";
  }

  const found =
    facts.filter(({ label }) => label === clue).length +
    countIn([quote?.text, excerpt].filter(Boolean).join("\n"), clue);

  return (
    found !== 1 &&
    `Its \`clue\` "${clue}" is on its screen ${found} times. Give one fact's label, or enough words copied exactly from its text to be found once.`
  );
}

function evidenceProblems(evidence: Evidence, { excerpt }: Fields) {
  const { mark, text = "" } = evidence.quote ?? {};
  const marks = mark ? countIn(text, mark) : 1;

  return [
    clueProblem(evidence, excerpt),
    marks !== 1 && `Its \`mark\` "${mark}" is in its quote ${marks} times. Copy words found once.`,
  ];
}

function saysAnswer(text: string, label: string): boolean {
  return label.length >= TELLING_CHARACTERS && ` ${words(text)} `.includes(` ${words(label)} `);
}

function answerProblems({ groupId, misses = [], text }: Case, { groups, items }: Fields) {
  const answer = groups.find(({ id }) => id === groupId)?.label ?? "";

  // Words that are in a case with another answer too give nothing away.
  const isGiven =
    groups.every(({ id, label }) => saysAnswer(text, label) === (id === groupId)) &&
    !items.some((item) => item.groupId !== groupId && saysAnswer(item.text, answer));

  return [
    ...groups.map(
      ({ id, label }) =>
        id !== groupId &&
        !misses.some((miss) => miss.groupId === id) &&
        `Write its line in \`misses\` for the wrong answer "${label}".`,
    ),
    isGiven && "Its text already says its answer. Say what's there and let the learner judge it.",
  ];
}

function sharedProblems({ example, excerpt, items }: Fields, hasPicture: boolean) {
  const drawings = new Set(
    [...(example ? [example] : []), ...items].map((item) => drawingOf(item)),
  );

  const labels = new Set([...(example ? [example] : []), ...items].map((item) => labelsOf(item)));
  const names = items.map(({ name = "" }) => words(name));
  const texts = items.map(({ text }) => words(text));

  return [
    !example && "Draw the finished case the opening tells in `example`, the way every case is.",
    drawings.size > 1 &&
      `Cases are drawn in different ways (${[...drawings].map((name) => name || "nothing").join("; ")}). Draw every case and the example the same one way.`,
    drawings.has("") &&
      !excerpt &&
      !hasPicture &&
      "A case shows only its sentence. Draw what it's judged by as `facts`, `amounts` or `quote`.",
    [...drawings].some((name) => name.includes(" and ")) &&
      "A case is drawn in two ways at once. Keep the one that settles it.",
    labels.size > 1 &&
      `Facts change labels from case to case (${[...labels].join("; ")}). Give every case and the example the same labels in the same order.`,
    new Set(names).size !== names.length && "Two cases have the same `name`. Give each its own.",
    new Set(texts).size !== texts.length &&
      "Two cases say the same sentence. Say in each `text` what that case is.",
  ];
}

/** What would make a case unclear on the one screen it has. */
export function caseProblems(fields: Fields, hasPicture: boolean): string[] {
  const each = fields.items.flatMap((item) =>
    [...evidenceProblems(item, fields), ...answerProblems(item, fields)].flatMap((problem) =>
      problem ? [`Case "${item.name ?? item.text}": ${problem}`] : [],
    ),
  );

  const example = fields.example ? evidenceProblems(fields.example, fields) : [];

  return [
    ...sharedProblems(fields, hasPicture),
    ...example.map((problem) => problem && `The example: ${problem}`),
    ...each,
  ].filter((problem) => typeof problem === "string");
}

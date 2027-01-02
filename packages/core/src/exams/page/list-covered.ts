import { type ExamStructure } from "../../library/exams/blueprint-contract";

type Subject = Pick<ExamStructure["subjects"][number], "topicGroups" | "topics">;

type Item = { number: string | null; text: string };

const MIN_HEADINGS = 2;

/** Past about two lines on a phone, an item's own list of what it holds follows its name. */
const LONG_ITEM = 90;

/** "2.1 ", "4. ", "7.1 - ": a notice's own count, never a year that opens an item. */
const ITEM_NUMBER = /^\s*(?<number>\d{1,3}(?:\.\d{1,3})*)[.)]?\s+(?:[-–—]\s+)?(?<text>\S.*)$/su;

const ITEM_LETTER = /^\s*\p{L}\)\s+(?=\S)/u;

const ADDRESS = String.raw`<?(?:https?://|www\.)[^\s>)]+>?`;

/** "Disponível em: <https://…>", in its own brackets or not, with every address it gives. */
const LINK_NOTE = new RegExp(
  String.raw`[\s,.;]*\(?(?:(?:dispon[ií]ve(?:l|is)|disponibles?|available)\s+(?:em|en|at|on)\s*:?\s*)?${ADDRESS}(?:\s+(?:e|y|and)\s+${ADDRESS})*\)?`,
  "giu",
);

/** "Estoques: objetivo, alcance" or "Estoques. Objetivo", but not "Lei n. 8.112" or "art. 5". */
const NAME_END = /:\s|(?<=\p{L}{4})\.\s+(?=\p{Lu})/u;

function toItems(topics: readonly string[]): Item[] {
  const found = topics.map((topic) => ITEM_NUMBER.exec(topic)?.groups);
  const numbers = found.flatMap((item) => item?.number ?? []);
  // A lone number that isn't a first item counts nothing: "5 pillars of Islam".
  const isCounted = numbers.length > 1 || numbers[0] === "1";

  const items = topics.map((topic, index) => {
    const numbered = isCounted ? found[index] : undefined;
    return { number: numbered?.number ?? null, text: numbered?.text ?? topic };
  });

  const leavesHeadingsUnnumbered = items[0]?.number === null;

  // A heading the notice left unnumbered: "Ética" right before "1.1 Princípios". In a list that opens
  // on a numbered one, the line can be the last of the heading above, so it stands for no other.
  return items.map((item, index) => {
    const next = items[index + 1]?.number;

    const parent =
      leavesHeadingsUnnumbered && next?.endsWith(".1") ? next.slice(0, -".1".length) : null;

    return { ...item, number: item.number ?? parent };
  });
}

function listTopItems(items: readonly Item[]): Item[] {
  const numbers = new Set(items.map((item) => item.number));
  const lastNumbered = items.findLastIndex((item) => item.number !== null);
  const opensInside = items[0]?.number?.includes(".") ?? false;

  const hasParent = ({ number }: Item) =>
    number !== null &&
    number
      .split(".")
      .some((_, index, parts) => index > 0 && numbers.has(parts.slice(0, index).join(".")));

  // "1.1 Ethics", "Codes of conduct", "1.2 Governance": the unnumbered lines are what 1.1 holds.
  return items.filter(
    (item, index) =>
      !hasParent(item) && !(opensInside && item.number === null && index < lastNumbered),
  );
}

function toName(text: string): string {
  const name = text.replace(ITEM_LETTER, "").replaceAll(LINK_NOTE, "").trim();
  const end = name.length > LONG_ITEM ? name.search(NAME_END) : -1;
  return end > 0 ? name.slice(0, end).trim() : name;
}

export function listCovered({ topicGroups = [], topics }: Subject): string[] {
  if (topicGroups.length >= MIN_HEADINGS) {
    return topicGroups.map((group) => group.name);
  }

  const items = toItems(topics);
  const top = listTopItems(items);
  const shown = top.length >= MIN_HEADINGS ? top : items;

  return [...new Set(shown.map((item) => toName(item.text)).filter(Boolean))];
}

import { type ExamStructure } from "../../library/exams/blueprint-contract";

type Subject = Pick<ExamStructure["subjects"][number], "topicGroups" | "topics">;

const MIN_HEADINGS = 2;

/** Past about two lines on a phone, an item's own list of what it holds follows its name. */
const LONG_ITEM = 90;

/** "2.1 ", "4. ", "7.1 - ", "a) ": how a notice counts an item, never a year that opens one. */
const ITEM_MARK = /^\s*(?:(?<number>\d{1,3}(?:\.\d{1,3})*)[.)]?|\p{L}\))\s+(?:[-–—]\s+)?(?=\S)/u;

/** "Estoques: objetivo, alcance" or "Estoques. Objetivo", but not "Lei n. 8.112" or "art. 5". */
const NAME_END = /:\s|(?<=\p{L}{4})\.\s+(?=\p{Lu})/u;

function toDepth(topic: string): number | null {
  return ITEM_MARK.exec(topic)?.groups?.number?.split(".").length ?? null;
}

/** The items at the top of the notice's own numbering. */
function listTopItems(topics: readonly string[]): string[] {
  const numbered = topics.map((topic) => toDepth(topic));
  const first = numbered[0] ?? 1;

  // "1.1 Ethics" then "Codes of conduct": only a list that opens on a sub-item leaves those inside it unnumbered.
  const unnumbered = first > 1 ? first + 1 : 1;
  const depths = numbered.map((depth) => depth ?? unnumbered);
  const top = Math.min(...depths);

  return topics.filter((_, index) => depths[index] === top);
}

function toName(topic: string): string {
  const text = topic.replace(ITEM_MARK, "");
  const end = text.length > LONG_ITEM ? text.search(NAME_END) : -1;
  return end > 0 ? text.slice(0, end) : text;
}

/** What a subject covers, short enough to scan: the plan has every item under these. */
export function listCovered({ topicGroups = [], topics }: Subject): string[] {
  if (topicGroups.length >= MIN_HEADINGS) {
    return topicGroups.map((group) => group.name);
  }

  const items = listTopItems(topics);
  const shown = items.length >= MIN_HEADINGS ? items : topics;

  return [...new Set(shown.map((topic) => toName(topic)))];
}

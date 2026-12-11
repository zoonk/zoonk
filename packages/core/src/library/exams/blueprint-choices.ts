import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type FactEntry, type FactSource, toFacts } from "./blueprint-fact-claims";
import { type KeptFacts } from "./blueprint-kept";
import {
  type ExtractionDocument,
  type Passage,
  toPartPassages,
  uniquePassages,
} from "./blueprint-passages";
import { findPassageLines } from "./passage-check";

type Extraction = BlueprintExtraction;
type Subject = Extraction["subjects"][number];

/** The count of a choice that takes several is its own claim: an option taken alone, such as a double-size one, would fail it. */
export function describeChoice({
  extraction,
  name,
  subject,
}: {
  extraction: Extraction;
  name: string;
  subject: Subject;
}): string {
  const isSeveral = extraction.choiceGroups.some((group) => group.name === subject.choiceGroup);

  return isSeveral
    ? `${name} is one of the options of "${subject.choiceGroup}"`
    : `${name} is one of the options of "${subject.choiceGroup}", of which each candidate takes only one`;
}

/** A "line" longer than a paragraph is a page without line breaks, so the quote is cited as it is. */
const MAX_LINE_LENGTH = 1500;

/**
 * A count quoted from inside a sentence ("must pick two according to the degree") can lose what it
 * counts, so the check reads it in the whole line the page holds it in.
 */
function toWholeLines({
  documents,
  passages,
}: {
  documents: ExtractionDocument[];
  passages: Passage[];
}): Passage[] {
  return passages.map((passage) => {
    const text = documents[passage.document - 1]?.text;
    const lines = text ? findPassageLines({ passage: passage.passage, text }) : [];
    const [line] = lines;

    return lines.length === 1 && line && line.length <= MAX_LINE_LENGTH
      ? { ...passage, passage: line }
      : passage;
  });
}

export function choiceFacts({ documents, extraction, found }: FactSource): FactEntry[] {
  return extraction.choiceGroups.flatMap((group, index) =>
    toFacts({
      claims: [
        {
          id: `choiceGroups.${index}`,
          statement: `Each candidate takes ${group.take} of the options of "${group.name}"`,
        },
      ],
      documents,
      passages: toPartPassages({
        found,
        name: group.name,
        own: toWholeLines({ documents, passages: group.passages }),
      }),
    }),
  );
}

export function toChoiceGroups({ extraction, kept }: { extraction: Extraction; kept: KeptFacts }) {
  return extraction.choiceGroups.flatMap((group, index) =>
    kept.has(`choiceGroups.${index}`) && group.take > 1
      ? [{ name: group.name, take: group.take }]
      : [],
  );
}

/**
 * The choices the check confirmed: one whose count it kept, or a choice of one with an option it
 * kept as part of it. Every kept option the reading put in a confirmed choice stays in it, since
 * the check judges each option alone and can reject one on the same evidence it accepted for
 * another, and an option left out would be studied by every learner as if they sat all of them. A
 * choice of several needs its count, or a learner would study one option of the several they take.
 * A compulsory subject read as an option breaks the exam's total, which reads the notice again.
 */
export function findConfirmedChoices({
  extraction,
  kept,
}: {
  extraction: Extraction;
  kept: KeptFacts;
}): Set<string> {
  const counted = toChoiceGroups({ extraction, kept }).map((choice) => choice.name);
  const several = new Set(extraction.choiceGroups.map((group) => group.name));

  const vouched = extraction.subjects.flatMap((subject, index) =>
    subject.choiceGroup &&
    !several.has(subject.choiceGroup) &&
    kept.has(`subjects.${index}.choiceGroup`)
      ? [subject.choiceGroup]
      : [],
  );

  return new Set([...counted, ...vouched]);
}

/**
 * The claim names who sits the subject, with the options' own passages, so a heading for a whole
 * area of them ("Área TI – Todas Especialidades") supports each option it covers. That no other
 * option sits it is no passage's claim: the reading check adds up each option's test instead.
 */
export function onlyForFacts({
  documents,
  extraction,
  found,
  id,
  name,
  passages,
  subject,
}: Pick<FactSource, "documents" | "extraction" | "found"> & {
  id: string;
  name: string;
  passages: Passage[];
  subject: Subject;
}): FactEntry[] {
  if (subject.onlyFor.length === 0) {
    return [];
  }

  const options = extraction.subjects.filter((item) => subject.onlyFor.includes(item.name));

  const list = new Intl.ListFormat("en", { type: "conjunction" }).format(
    subject.onlyFor.map((option) => `"${option}"`),
  );

  return toFacts({
    claims: [
      { id: `${id}.onlyFor`, statement: `${name} is in the test of the candidates of ${list}` },
    ],
    documents,
    passages: uniquePassages([
      ...passages,
      ...options.flatMap((option) =>
        toPartPassages({ found, name: option.name, own: option.passages }),
      ),
    ]),
  });
}

import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type FactEntry, type FactSource, toFacts } from "./blueprint-fact-claims";
import { type KeptFacts } from "./blueprint-kept";
import {
  type ExtractionDocument,
  type Passage,
  toPartPassages,
  uniquePassages,
} from "./blueprint-passages";
import { findPassageLines } from "./passage-lines";

type Extraction = BlueprintExtraction;
type Subject = Extraction["subjects"][number];

/**
 * The count of a choice that takes several is its own claim: an option taken alone, such as a
 * double-size one, would fail it. A pick of one is scoped to the choice, since the same subject can
 * be taken again elsewhere (a Matura language as an additional subject too).
 */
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
    : `${name} is one of the options of "${subject.choiceGroup}", of which each candidate picks one for it, whatever they may take elsewhere in the exam`;
}

/** A "line" longer than a paragraph is a page without line breaks, so the quote is cited as it is. */
const MAX_LINE_LENGTH = 1500;

/**
 * A count quoted from inside a sentence ("must pick two according to the degree") can lose what it
 * counts, and an option's quote of a long list can elide its own name, so the check reads each in
 * the whole line the page holds it in.
 */
export function toWholeLines({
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

function describeFixedPick({ group, options }: { group: string; options: string[] }): string {
  const list = new Intl.ListFormat("en", { type: "conjunction" }).format(
    options.map((option) => `"${option}"`),
  );

  return options.length === 1
    ? `A candidate who takes ${list} takes no other option of "${group}"`
    : `${list} are taken only together, and with no other option of "${group}"`;
}

/** A fixed pick cites its own passages and each of its options', since a line can name them only as "these two". */
function toFixedPickPassages({
  extraction,
  found,
  group,
  pick,
}: Pick<FactSource, "extraction" | "found"> & {
  group: Extraction["choiceGroups"][number];
  pick: Extraction["choiceGroups"][number]["fixedPicks"][number];
}): Passage[] {
  const options = extraction.subjects.filter((subject) => pick.options.includes(subject.name));

  return uniquePassages([
    ...toPartPassages({ found, name: group.name, own: pick.passages }),
    ...options.flatMap((option) =>
      toPartPassages({ found, name: option.name, own: option.passages }),
    ),
  ]);
}

/**
 * The least a candidate takes when they choose how many, 0 when they may take none; null when each
 * takes `take`. An option that fills every place alone is a fixed pick, never a smaller count:
 * EXANI-II's Premedicina doesn't let a candidate take one ordinary module.
 */
export function toFewest({
  fewest,
  fixedPicks,
  take,
}: Extraction["choiceGroups"][number]): number | null {
  const isLone = fixedPicks.some((pick) => pick.options.length < take);
  return !isLone && fewest !== null && fewest >= 0 && fewest < take ? fewest : null;
}

/**
 * How many options each candidate takes. When they may take every option, the claim names no
 * number: documents that let candidates take any of a list rarely count it, and each option's own
 * claim already says it's on the list.
 */
function describeCount({
  extraction,
  group,
}: {
  extraction: Extraction;
  group: Extraction["choiceGroups"][number];
}): string {
  const fewest = toFewest(group);
  const options = extraction.subjects.filter((subject) => subject.choiceGroup === group.name);
  const name = `the options of "${group.name}"`;

  if (fewest === null) {
    return `Each candidate takes ${group.take} of ${name}`;
  }

  if (group.take < options.length) {
    return `Each candidate takes from ${fewest} to ${group.take} of ${name}`;
  }

  return fewest === 0
    ? `Candidates choose which of ${name} they take, if any`
    : `Each candidate takes at least ${fewest} of ${name}, as many as they choose`;
}

/**
 * A choice where one option fills every place alone states that exception, since a passage that
 * names it contradicts "each candidate takes two"; it cites the exception's passages too, since a
 * claim that adds what its passages don't say fails the other way.
 */
function countFacts({
  documents,
  extraction,
  found,
  group,
  index,
}: FactSource & { group: Extraction["choiceGroups"][number]; index: number }): FactEntry[] {
  const lone = group.fixedPicks.filter((pick) => pick.options.length < group.take);

  const own = toPartPassages({
    found,
    name: group.name,
    own: toWholeLines({ documents, passages: group.passages }),
  });

  const statement =
    lone.length > 0
      ? `Each candidate's test has ${group.take} places for the options of "${group.name}", which an option can fill alone`
      : describeCount({ extraction, group });

  return toFacts({
    claims: [{ id: `choiceGroups.${index}`, statement }],
    documents,
    passages: uniquePassages([
      ...own,
      ...lone.flatMap((pick) => toFixedPickPassages({ extraction, found, group, pick })),
    ]),
  });
}

export function choiceFacts({ documents, extraction, found }: FactSource): FactEntry[] {
  return extraction.choiceGroups.flatMap((group, index) => [
    ...countFacts({ documents, extraction, found, group, index }),
    ...group.fixedPicks.flatMap((pick, pickIndex) =>
      toFacts({
        claims: [
          {
            id: `choiceGroups.${index}.fixedPicks.${pickIndex}`,
            statement: describeFixedPick({ group: group.name, options: pick.options }),
          },
        ],
        documents,
        passages: toFixedPickPassages({ extraction, found, group, pick }),
      }),
    ),
  ]);
}

/** Each kept count, with the fixed picks the check kept; reading them needs the count. */
export function toChoiceGroups({ extraction, kept }: { extraction: Extraction; kept: KeptFacts }) {
  return extraction.choiceGroups.flatMap((group, index) => {
    if (!kept.has(`choiceGroups.${index}`) || group.take <= 1) {
      return [];
    }

    const fixedPicks = group.fixedPicks.flatMap((pick, pickIndex) =>
      kept.has(`choiceGroups.${index}.fixedPicks.${pickIndex}`) ? [pick.options] : [],
    );

    const fewest = toFewest(group);

    return [
      {
        ...(fewest !== null && { fewest }),
        ...(fixedPicks.length > 0 && { fixedPicks }),
        name: group.name,
        take: group.take,
      },
    ];
  });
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

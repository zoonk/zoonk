import { findExamWordingProblems } from "@zoonk/ai/tasks/research/exam-word-translations";
import { normalizeString } from "@zoonk/utils/string";
import { matchAreasToSubjects } from "../../../exams/_utils/match-areas";
import { type ExamStructure } from "../blueprint-contract";
import { readTestedLanguage } from "../blueprint-language";
import { toTopicKey } from "../topic-key";
import { type ExamText } from "./exam-text";
import { type ExamWords, listExamWords, localizeExam } from "./exam-words";

type Named = { localized: string; official: string };

function pairNames(official: readonly string[], localized: readonly string[]): Named[] {
  return official.flatMap((name, index) => {
    const wording = localized[index];
    return wording === undefined ? [] : [{ localized: wording, official: name }];
  });
}

/** Two of the documents' names that a learner would read as one. */
function findMerged({
  key = normalizeString,
  names,
  what,
}: {
  key?: (name: string) => string;
  names: readonly Named[];
  what: string;
}): string[] {
  const byWording = Map.groupBy(names, ({ localized }) => key(localized));

  return [...byWording.values()].flatMap((same) => {
    const officials = [...new Set(same.map(({ official }) => official))];
    const [first, second] = officials;

    return first && second && new Set(officials.map((name) => key(name))).size > 1
      ? [`${what} "${first}" and "${second}" are both written "${same[0]?.localized}"`]
      : [];
  });
}

function listGroups(structure: ExamStructure): string[] {
  return [
    ...structure.subjects.flatMap((subject) => [
      subject.group ?? "",
      ...(subject.otherGroups ?? []),
    ]),
    ...(structure.mock?.scoring.parts ?? []).map((part) => part.name),
  ];
}

function listChoiceGroups(structure: ExamStructure): string[] {
  return [
    ...structure.subjects.map((subject) => subject.choiceGroup ?? ""),
    ...(structure.choiceGroups ?? []).map((group) => group.name),
  ];
}

function listSections(structure: ExamStructure): string[] {
  return (structure.mock?.sections ?? []).map((section) => section.name);
}

function namesOf(subject: ExamStructure["subjects"][number]): string[] {
  return [subject.name, subject.shortName].filter((name) => typeof name === "string");
}

/** The first of a subject's names that no longer finds that subject alone, as plan areas do. */
function findLostNames(subjects: ExamStructure["subjects"]): (string | undefined)[] {
  return subjects.map((subject, index) => {
    const areas = namesOf(subject);
    const matches = matchAreasToSubjects({ areas, subjects });
    return areas.find((area) => matches.get(area) !== index);
  });
}

function findLostSubjects({
  localized,
  official,
}: {
  localized: ExamStructure["subjects"];
  official: ExamStructure["subjects"];
}): string[] {
  const before = findLostNames(official);
  const after = findLostNames(localized);

  return official.flatMap((subject, index) =>
    before[index] === undefined && after[index] !== undefined
      ? [`Subject "${subject.name}" is no longer the only one "${after[index]}" names`]
      : [],
  );
}

function findMismatchedSections({
  localized,
  official,
  words,
}: {
  localized: ExamStructure;
  official: ExamStructure;
  words: ExamWords;
}): string[] {
  const originalSections = listSections(official);
  const translatedSections = listSections(localized);
  const before = matchAreasToSubjects({ areas: originalSections, subjects: official.subjects });
  const after = matchAreasToSubjects({ areas: translatedSections, subjects: localized.subjects });

  return originalSections.flatMap((section, index) => {
    const subject = before.get(section);
    const original = subject === undefined ? undefined : official.subjects[subject];
    const translated = translatedSections[index];

    return original &&
      translated !== undefined &&
      Object.hasOwn(words, section) &&
      namesOf(original).every((name) => Object.hasOwn(words, name)) &&
      after.get(translated) !== subject
      ? [`Section "${section}" no longer matches its subject`]
      : [];
  });
}

/** A written part named as its paper or a subject would be taken for that paper or subject. */
function findUnclearWrittenParts({
  exam,
  localized,
  words,
}: {
  exam: ExamText;
  localized: ExamStructure;
  words: ExamWords;
}): string[] {
  const parts = listExamWords(exam).flatMap(({ kind, sameAs, text }) => {
    const name = kind === "writtenPart" ? words[text] : undefined;
    return name ? [{ name, sameAs, text }] : [];
  });

  return parts.flatMap(({ name, sameAs, text }) => {
    if (sameAs) {
      return name === (words[sameAs] ?? sameAs) ? [] : [`"${text}" isn't worded as "${sameAs}"`];
    }

    const others = [
      ...listSections(localized),
      ...localized.subjects.flatMap((subject) => namesOf(subject)),
      ...parts.flatMap((part) => (part.text === text ? [] : [part.name])),
    ];

    return others.some((other) => normalizeString(other) === normalizeString(name))
      ? [`"${text}" is written "${name}", which names another part of the exam`]
      : [];
  });
}

function findMergedTopics({
  localized,
  official,
}: {
  localized: ExamStructure["subjects"];
  official: ExamStructure["subjects"];
}): string[] {
  return official.flatMap((subject, index) =>
    findMerged({
      key: toTopicKey,
      names: pairNames(subject.topics, localized[index]?.topics ?? []),
      what: `In "${subject.name}", topics`,
    }),
  );
}

/**
 * Names are the keys plans, picks and areas store, so two of them a wording makes one would be
 * taken for each other. Empty when the wording keeps every name apart.
 */
function findExamWordProblems({ exam, words }: { exam: ExamText; words: ExamWords }): string[] {
  const official = exam.structure;
  const localized = localizeExam(exam, words).structure;

  const merged = [
    {
      list: (structure: ExamStructure) => structure.subjects.map(({ name }) => name),
      what: "Subjects",
    },
    { list: listGroups, what: "Parts" },
    { list: listChoiceGroups, what: "Choices" },
    { list: listSections, what: "Sections" },
  ].flatMap(({ list, what }) =>
    findMerged({ names: pairNames(list(official), list(localized)), what }),
  );

  return [
    ...merged,
    ...findMergedTopics({ localized: localized.subjects, official: official.subjects }),
    ...findLostSubjects({ localized: localized.subjects, official: official.subjects }),
    ...findMismatchedSections({ localized, official, words }),
    ...findUnclearWrittenParts({ exam, localized, words }),
  ];
}

export function changedWordingProblems({
  exam,
  language,
  before,
  after,
}: {
  exam: ExamText;
  language: string;
  before: ExamWords;
  after: ExamWords;
}) {
  const known = new Set(findExamWordProblems({ exam, words: before }));

  const lines = listExamWords(exam).flatMap((word) => {
    const translation = after[word.text];
    return translation && translation !== before[word.text] ? [{ ...word, translation }] : [];
  });

  return [
    ...findExamWordProblems({ exam, words: after }).filter((problem) => !known.has(problem)),
    ...findExamWordingProblems({
      language,
      lines,
      testedLanguage: readTestedLanguage(exam.structure),
    }),
  ];
}

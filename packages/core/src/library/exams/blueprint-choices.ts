import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type FactEntry, type FactSource, toFacts } from "./blueprint-fact-claims";
import { type KeptFacts } from "./blueprint-kept";
import { toPartPassages } from "./blueprint-passages";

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
      passages: toPartPassages({ found, name: group.name, own: group.passages }),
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

function findKeptTotal({ extraction, kept }: { extraction: Extraction; kept: KeptFacts }) {
  const mockTotal = extraction.mock?.totalQuestions ?? null;

  if (mockTotal !== null && kept.has("mock.totalQuestions")) {
    return mockTotal;
  }

  const { questionCount } = extraction.edition;
  return questionCount !== null && kept.has("edition.questionCount") ? questionCount : null;
}

/** Options whose confirmed questions together outnumber the exam's: no candidate could sit them all. */
function findOverfullChoices({ extraction, kept }: { extraction: Extraction; kept: KeptFacts }) {
  const total = findKeptTotal({ extraction, kept });

  const options = extraction.subjects.flatMap((subject, index) => {
    const id = `subjects.${index}`;
    const isCounted = kept.has(id) && kept.has(`${id}.questions`);

    return subject.choiceGroup && subject.questions && isCounted
      ? [{ group: subject.choiceGroup, questions: subject.questions }]
      : [];
  });

  return [...new Set(options.map((option) => option.group))].filter((group) => {
    const counted = options.filter((option) => option.group === group);
    const sum = counted.reduce((all, option) => all + option.questions, 0);
    return total !== null && counted.length > 1 && sum > total;
  });
}

/**
 * The choices the check confirmed: one whose count it kept, one with an option it kept as part of
 * it, or one whose options' kept counts together outnumber the exam's kept total. Every option the
 * reading put in a confirmed choice stays in it, since an option left out would be studied by every
 * learner as if they sat all of them.
 */
export function findConfirmedChoices({
  extraction,
  kept,
}: {
  extraction: Extraction;
  kept: KeptFacts;
}): Set<string> {
  const counted = toChoiceGroups({ extraction, kept }).map((choice) => choice.name);

  const vouched = extraction.subjects.flatMap((subject, index) =>
    subject.choiceGroup && kept.has(`subjects.${index}.choiceGroup`) ? [subject.choiceGroup] : [],
  );

  return new Set([...counted, ...vouched, ...findOverfullChoices({ extraction, kept })]);
}

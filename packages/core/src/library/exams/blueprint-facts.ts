import { type CitedFact } from "@zoonk/ai/tasks/research/check-cited-facts";
import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { type FormatCount } from "@zoonk/ai/tasks/research/extract-question-formats";
import { type PartialCreditRule } from "@zoonk/ai/tasks/research/partial-credit";
import { splitEvenly } from "@zoonk/utils/split-evenly";
import { choiceFacts, describeChoice, onlyForFacts, toWholeLines } from "./blueprint-choices";
import { FORMAT_WORDS, type FactEntry, type FactSource, toFacts } from "./blueprint-fact-claims";
import { groupFacts, namesEither } from "./blueprint-group-facts";
import { testedLanguageFacts } from "./blueprint-language";
import { listSittingPassages, mockFacts } from "./blueprint-mock-facts";
import {
  type ExtractionDocument,
  type Passage,
  isInLearnerNotes,
  listCountPassages,
  listFoundPassages,
  listMarkingPassages,
  toPartPassages,
  uniquePassages,
} from "./blueprint-passages";

type Extraction = BlueprintExtraction;

function nameFormat(format: Pick<Extraction["formats"][number], "kind" | "passage">): string {
  return `${FORMAT_WORDS[format.kind]} ("${format.passage}")`;
}

const DATE_WORDS: Record<Extraction["dates"][number]["kind"], string> = {
  exam: "The exam takes place",
  other: "An event of the exam",
  registrationEnd: "Registration closes",
  registrationStart: "Registration opens",
  results: "Results come out",
};

const PERCENT = 100;

type Subject = Extraction["subjects"][number];

/** A written or oral test is one of the subjects, but the check reads "subject" as a discipline. */
function isTestSubject({ extraction, subject }: { extraction: Extraction; subject: Subject }) {
  return (extraction.mock?.sections ?? []).some(
    (section) =>
      section.kind !== "objective" &&
      [subject.name, subject.group ?? ""].some((label) => namesEither(label, section.name)),
  );
}

/**
 * The check reads "subject" as a discipline: a written test, or a choice's option such as a
 * specialty's own test, is named as what it is.
 */
function describeSubjectKind({
  extraction,
  subject,
}: {
  extraction: Extraction;
  subject: Subject;
}) {
  if (isTestSubject({ extraction, subject })) {
    return "Exam test";
  }

  return subject.choiceGroup ? "Option" : "Subject";
}

function subjectFacts({ documents, extraction, found, material }: FactSource): FactEntry[] {
  return extraction.subjects.flatMap((subject, index) => {
    const id = `subjects.${index}`;
    const kind = describeSubjectKind({ extraction, subject });
    const name = `${kind} "${subject.name}"`;

    // An option's own line rarely says what it's an option of ("| Derecho | | Química |"), and its
    // choice's lines do, with how many questions each option has.
    const choice = extraction.choiceGroups.find((group) => group.name === subject.choiceGroup);

    const own = subject.choiceGroup
      ? toWholeLines({ documents, passages: [...subject.passages, ...(choice?.passages ?? [])] })
      : subject.passages;

    const passages = toPartPassages({ found, name: subject.name, own });

    const claims = toFacts({
      claims: [
        { id, settled: material && isInLearnerNotes({ documents, subject }), statement: name },
        subject.weight !== null && {
          id: `${id}.weight`,
          statement: `${name} is worth ${Math.round(subject.weight * PERCENT)}% of the final score`,
        },
        Boolean(subject.choiceGroup) && {
          id: `${id}.choiceGroup`,
          statement: describeChoice({ extraction, name, subject }),
        },
        Boolean(subject.partOf) && {
          id: `${id}.partOf`,
          statement: `${name}'s questions are part of "${subject.partOf}"`,
        },
      ],
      documents,
      passages,
    });

    // A table can count a subject's questions in points ("DISCIPLINA | PONTOS"), and only the line
    // with the whole test's total says each question is worth one.
    const counts = toFacts({
      claims: [
        subject.questions !== null && {
          id: `${id}.questions`,
          statement: subject.choiceGroup
            ? `${name}, one of the options of "${subject.choiceGroup}", has ${subject.questions} questions when a candidate takes it`
            : `${name} has ${subject.questions} questions`,
        },
      ],
      documents,
      passages: uniquePassages([...passages, ...(extraction.mock?.passages ?? [])]),
    });

    const groups = groupFacts({ documents, extraction, found, id, name, passages, subject });

    const onlyFor = onlyForFacts({ documents, extraction, found, id, name, passages, subject });

    return [...claims, ...counts, ...groups, ...onlyFor];
  });
}

const PARTIAL_CREDIT_WORDS: Record<PartialCreditRule, string> = {
  allOrNothing: "only picking all the right options and no wrong one earns a question's marks",
  perOption:
    "each right option picked earns part of the marks while no wrong option is picked, all of them the full marks, and a wrong pick loses marks",
  perRightPick:
    "each right option picked earns its share of the marks while no wrong option is picked",
  plusMinus: "each right pick earns a mark and each wrong pick loses one",
};

function partialCreditFacts({
  documents,
  extraction,
  format,
  id,
}: Omit<FactSource, "found"> & { format: Extraction["formats"][number]; id: string }): FactEntry[] {
  const rule = format.select && format.select !== 1 ? format.partialCredit : null;

  return rule
    ? toFacts({
        claims: [
          {
            id: `${id}.partialCredit`,
            statement: `In ${nameFormat(format)} that ask for several options, ${PARTIAL_CREDIT_WORDS[rule]}`,
          },
        ],
        documents,
        passages: [format, ...listMarkingPassages(format), ...(extraction.mock?.passages ?? [])],
      })
    : [];
}

const COUNT_PART_WORDS: Record<FormatCount["per"], string> = {
  exam: "in the exam",
  paper: "in each paper",
  section: "in its section",
  subject: "in each subject",
};

function countFacts({
  documents,
  format,
  id,
}: Omit<FactSource, "extraction" | "found"> & {
  format: Extraction["formats"][number];
  id: string;
}): FactEntry[] {
  const { count } = format;

  if (!count || count.value <= 0) {
    return [];
  }

  const kind = nameFormat(format);
  const part = COUNT_PART_WORDS[count.per];

  return toFacts({
    claims: [
      {
        id: `${id}.count`,
        statement:
          count.unit === "percent"
            ? `Share of the questions ${part} that are ${kind}: about ${count.value}%`
            : `Number of ${kind} ${part}: ${count.value}`,
      },
    ],
    documents,
    passages: [format, ...listCountPassages(format)],
  });
}

function formatFacts({ documents, extraction }: FactSource): FactEntry[] {
  return extraction.formats.flatMap((format, index) => {
    const id = `formats.${index}`;
    const isOther = format.kind === "other";
    const kind = isOther ? format.description : FORMAT_WORDS[format.kind];

    // The number of options is its own claim: a notice that names the format without it keeps the format.
    const claims = toFacts({
      claims: [
        { id, statement: `Question format: ${kind}` },
        !isOther && {
          id: `${id}.description`,
          statement: `Question format: ${format.description}`,
        },
        format.options !== null && {
          id: `${id}.options`,
          statement: `Question format: ${kind}, ${format.options} options each`,
        },
      ],
      documents,
      passages: [format],
    });

    return [
      ...claims,
      ...partialCreditFacts({ documents, extraction, format, id }),
      ...countFacts({ documents, format, id }),
    ];
  });
}

function editionFacts({ documents, extraction }: FactSource): FactEntry[] {
  const { passages, questionCount, year } = extraction.edition;

  return toFacts({
    claims: [
      year !== null && { id: "edition.year", statement: `This is the exam's ${year} edition` },
      questionCount !== null && {
        id: "edition.questionCount",
        statement: `The exam has ${questionCount} questions or items in total`,
      },
    ],
    documents,
    passages,
  });
}

function singleFacts(source: FactSource): FactEntry[] {
  const { documents, extraction } = source;
  const sittings = listSittingPassages(source);

  const fact = (id: string, passage: Passage, statement: string) =>
    toFacts({ claims: [{ id, statement }], documents, passages: [passage] });

  return [
    ...extraction.rules.flatMap((rule, index) =>
      fact(`rules.${index}`, rule, `Rule: ${rule.text}`),
    ),
    ...extraction.dates.flatMap((date, index) =>
      toFacts({
        claims: [
          {
            id: `dates.${index}`,
            statement: `${DATE_WORDS[date.kind]} on ${date.date}: ${date.label}`,
          },
          date.startTime !== null && {
            id: `dates.${index}.startTime`,
            statement: `${date.label} on ${date.date} starts at ${date.startTime}`,
          },
        ],
        documents,
        passages: uniquePassages([
          date,
          ...(date.kind === "exam" ? (sittings.get(date.date) ?? []) : []),
        ]),
      }),
    ),
    ...extraction.topicFrequency.flatMap((item, index) =>
      fact(
        `topicFrequency.${index}`,
        item,
        `Topic "${item.topic}" of "${item.subject}" appears ${item.level}: ${item.basis}${item.appearances === null ? "" : `; ${item.appearances} questions`}`,
      ),
    ),
  ];
}

function reusePolicyFacts({ documents, extraction }: FactSource): FactEntry[] {
  const { document, passage, pastQuestions } = extraction.reusePolicy;

  if (pastQuestions === "unknown" || document === null || !passage) {
    return [];
  }

  const statement =
    pastQuestions === "allowedWithCitation"
      ? "The organizer allows reproducing its exam questions when the source is cited."
      : "The organizer doesn't allow reproducing its exam questions.";

  return toFacts({
    claims: [{ id: "reusePolicy", statement }],
    documents,
    passages: [{ document, passage }],
  });
}

export function listBlueprintFacts({
  documents,
  exam,
  extraction,
  material,
}: {
  documents: ExtractionDocument[];
  exam?: string;
  extraction: BlueprintExtraction;
  material?: boolean;
}): FactEntry[] {
  const found = listFoundPassages({ documents, extraction });
  const source = { documents, exam, extraction, found, material };

  return [
    ...subjectFacts(source),
    ...choiceFacts(source),
    ...formatFacts(source),
    ...mockFacts(source),
    ...editionFacts(source),
    ...singleFacts(source),
    ...testedLanguageFacts(source),
    ...reusePolicyFacts(source),
  ];
}

/** Checking many claims at once can exhaust the model's output budget. */
const CHECK_BATCH_SIZE = 16;

export function toCheckBatches(facts: CitedFact[]): CitedFact[][] {
  return splitEvenly({ items: facts, size: CHECK_BATCH_SIZE });
}

export function toCitedFacts(facts: FactEntry[]): CitedFact[] {
  return facts
    .filter((item) => item.found && !item.settled)
    .map((item) => ({
      id: item.id,
      passage: item.citations.map((citation) => citation.passage).join(" … "),
      statement: item.statement,
    }));
}

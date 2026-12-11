import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { normalizeString } from "@zoonk/utils/string";
import { isValidDate } from "./blueprint-content";
import { type FactEntry, type FactSource, toFacts } from "./blueprint-fact-claims";
import {
  type ExtractionDocument,
  type Passage,
  toPartPassages,
  uniquePassages,
} from "./blueprint-passages";
import { pointsFacts } from "./blueprint-points-facts";
import { writtenRuleFacts } from "./blueprint-written-facts";

type Mock = NonNullable<BlueprintExtraction["mock"]>;
type Task = Mock["sections"][number]["tasks"][number];

const SCORING_WORDS: Record<Exclude<Mock["scoring"]["method"], "other">, string> = {
  itemResponseTheory: "scored with item response theory",
  raw: "the score of its objective questions is the number or share of right answers",
  scaled: "the result is reported on a score scale, such as bands or points",
  wrongCancelsRight: "a wrong answer loses points",
};

// Short answers are written too, so the check needs to hear which tasks are left out.
const NOT_WRITTEN =
  ", not counting its written tasks (essays, worked solutions and other long answers)";

/** Boards count true-false "itens"; mocks size objective sittings from it, so written tasks stay out. */
function describeQuestionTotal({ mock, total }: { mock: Mock; total: number }) {
  const written = mock.sections.some((section) => section.kind === "written");
  return `The exam has ${total} questions or items in total${written ? NOT_WRITTEN : ""}`;
}

function describeScoring(scoring: Mock["scoring"]): string {
  return scoring.method === "other" ? scoring.description : SCORING_WORDS[scoring.method];
}

function describeScale(scale: NonNullable<Mock["scoring"]["scale"]>): string {
  const name = scale.name ? `${scale.name}, ` : "";
  const pass = scale.passScore === null ? "" : `; ${scale.passScore} passes`;

  const conversion = scale.fromPercent
    ? `; the score is ${scale.fromPercent.base} plus ${scale.fromPercent.perPercent} per percent of right answers`
    : "";

  const step = scale.step ? `, in steps of ${scale.step}` : "";
  // Notices state a scale by its top ("a 100-point scale"), so a zero they leave unsaid isn't claimed.
  const range = scale.min === 0 ? `up to ${scale.max}` : `from ${scale.min} to ${scale.max}`;
  return `The result is reported on a scale (${name}${range}${step})${pass}${conversion}`;
}

function describeNavigation(
  name: string,
  navigation: NonNullable<Mock["sections"][number]["navigation"]>,
): string {
  const rules = [
    navigation.forwardOnly && "a question can't be returned to once left",
    navigation.itemSeconds !== null && `each question has ${navigation.itemSeconds} seconds`,
    navigation.mustAnswer && "a question must be answered before the next one shows",
    navigation.answerChanges !== null &&
      `a review at its end may change up to ${navigation.answerChanges} answers`,
  ].filter((rule) => typeof rule === "string");

  return `${name}: ${rules.join("; ")}`;
}

function namePart({ task, taskIndex }: { task: Task; taskIndex: number }): string {
  const own = task.passages[0];
  return own ? `the recording part quoted as "${own.passage}"` : `recording part ${taskIndex + 1}`;
}

function taskFacts({
  documents,
  id,
  name,
  passages,
  section,
}: {
  documents: ExtractionDocument[];
  id: string;
  name: string;
  passages: Passage[];
  section: Mock["sections"][number];
}): FactEntry[] {
  const isListening = section.kind === "listening";

  return section.tasks.flatMap((task, taskIndex) => {
    const taskId = `${id}.tasks.${taskIndex}`;
    const part = `${name}: ${namePart({ task, taskIndex })}`;

    const facts = toFacts({
      claims: [
        isListening
          ? { id: taskId, statement: `${part} has ${task.count} questions` }
          : { id: taskId, statement: `${name} asks ${task.count} × ${task.description}` },
        isListening && {
          id: `${taskId}.description`,
          statement: `${name} has a recording part: ${task.description}`,
        },
        Boolean(task.officialIdentifier) && {
          id: `${taskId}.officialIdentifier`,
          statement: `${task.description} is identified as "${task.officialIdentifier}"`,
        },
        typeof task.lines === "number" && {
          id: `${taskId}.lines`,
          statement: `${task.description} has a maximum of ${task.lines} lines per answer`,
        },
        typeof task.points === "number" && {
          id: `${taskId}.points`,
          statement: `${task.description} is worth ${task.points} points per answer`,
        },
        Boolean(task.subjects?.length) && {
          id: `${taskId}.subjects`,
          statement: `${task.description} asks about: ${task.subjects?.join("; ")}`,
        },
        typeof task.handwritten === "boolean" && {
          id: `${taskId}.handwritten`,
          statement: `${task.description} ${task.handwritten ? "is handwritten" : "is explicitly not handwritten"}`,
        },
        task.plays !== null && {
          id: `${taskId}.plays`,
          statement: `${part} is played ${task.plays} time${task.plays === 1 ? "" : "s"}`,
        },
      ],
      documents,
      passages: uniquePassages([...task.passages, ...passages]),
    });

    return [...facts, ...writtenRuleFacts({ documents, id: taskId, task })];
  });
}

/** A written test timed with the objective questions shares their section's name: the sitting's. */
function listWrittenParts({
  section,
  sections,
}: {
  section: Mock["sections"][number];
  sections: Mock["sections"];
}): Mock["sections"] {
  return section.kind === "objective"
    ? sections.filter(
        (other) =>
          other.kind === "written" &&
          other.day === section.day &&
          normalizeString(other.name) === normalizeString(section.name),
      )
    : [];
}

/** Lines read from other parts of the reading back a claim only when they're in the documents. */
function keepFound({ found, passages }: { found: Passage[]; passages: Passage[] }): Passage[] {
  return passages.filter((passage) =>
    found.some((item) => item.document === passage.document && item.passage === passage.passage),
  );
}

/** A day number counts the notice's exam dates, so its claim reads them all. */
function listExamDates({ extraction, found }: FactSource) {
  const dates = extraction.dates.filter(
    (date) =>
      date.kind === "exam" &&
      found.some((item) => item.document === date.document && item.passage === date.passage),
  );

  return {
    days: [
      ...new Set(dates.flatMap((date) => (isValidDate(date.date) ? [date.date] : []))),
    ].toSorted(),
    passages: found.filter((item) =>
      dates.some((date) => date.document === item.document && date.passage === item.passage),
    ),
  };
}

/**
 * No passage says "day 4", so the claim names its date and the dates it counts, or the check
 * doubts a true day. A reading whose days aren't numbered 1 to its count of dates can't say which
 * date is which.
 */
function describeDays({ days, sections }: { days: string[]; sections: Mock["sections"] }) {
  const numbered = sections.flatMap((section) => (section.day === null ? [] : [section.day]));

  const isMatched =
    new Set(numbered).size === days.length &&
    numbered.every((day) => day >= 1 && day <= days.length);

  return (day: number) => {
    const date = isMatched ? days[day - 1] : undefined;

    return date
      ? {
          day: `exam day ${day}: it takes place on ${date}, and the exam takes place on these dates, in order: ${days.join(", ")}`,
          sitting: `on ${date}`,
        }
      : { day: `exam day ${day}`, sitting: `on exam day ${day}` };
  };
}

function sectionFacts({
  documents,
  extraction,
  found,
  mock,
}: FactSource & { mock: Mock }): FactEntry[] {
  const examDates = listExamDates({ documents, extraction, found });
  const describeDay = describeDays({ days: examDates.days, sections: mock.sections });

  // A one-day exam's day is its own claim, so a notice that never numbers its day keeps the times.
  const isMultiDay = new Set(mock.sections.map((section) => section.day ?? 1)).size > 1;

  return mock.sections.flatMap((section, index) => {
    const id = `mock.sections.${index}`;
    // "Section" reads as a subject area to the check when a notice splits its exam into areas, and
    // "timed" is a detail a part the notice gives no time for doesn't state.
    const name = `${section.minutes === null ? "Part" : "Timed part"} of the exam "${section.name}"`;

    const written = listWrittenParts({ section, sections: mock.sections });

    const passages = toPartPassages({
      found,
      name: section.name,
      own: [
        ...section.passages,
        ...keepFound({ found, passages: written.flatMap((part) => part.passages) }),
        ...mock.passages,
      ],
    });

    const day = section.day === null ? null : describeDay(section.day);

    const dayClaims = toFacts({
      claims: [
        section.minutes !== null && {
          id: `${id}.minutes`,
          statement: `${name}${isMultiDay && day ? ` ${day.sitting}` : ""} lasts ${section.minutes} minutes`,
        },
        day !== null && { id: `${id}.day`, statement: `${name} is on ${day.day}` },
      ],
      documents,
      passages: day ? uniquePassages([...passages, ...examDates.passages]) : passages,
    });

    const claims = toFacts({
      claims: [
        { id, statement: name },
        section.questions !== null && {
          id: `${id}.questions`,
          statement: `${name} has ${section.questions} questions${written.length > 0 ? NOT_WRITTEN : ""}`,
        },
        Boolean(section.session) && {
          id: `${id}.session`,
          statement: `${name} takes place in the "${section.session}" session`,
        },
        Boolean(section.tools) && {
          id: `${id}.tools`,
          statement: `${name} allows or gives: ${section.tools}`,
        },
        typeof section.breakAfterMinutes === "number" && {
          id: `${id}.breakAfterMinutes`,
          statement: `${name} is followed by a break of ${section.breakAfterMinutes} minutes`,
        },
        section.navigation !== null && {
          id: `${id}.navigation`,
          statement: describeNavigation(name, section.navigation),
        },
      ],
      documents,
      passages,
    });

    return [...claims, ...dayClaims, ...taskFacts({ documents, id, name, passages, section })];
  });
}

export function mockFacts({ documents, extraction, found }: FactSource): FactEntry[] {
  const { mock } = extraction;

  if (!mock) {
    return [];
  }

  const scoring = toFacts({
    claims: [
      { id: "mock.scoring", statement: `Scoring: ${describeScoring(mock.scoring)}` },
      mock.scoring.method !== "other" && {
        id: "mock.scoring.description",
        statement: `Scoring: ${mock.scoring.description}`,
      },
      mock.scoring.relative && {
        id: "mock.scoring.relative",
        statement: "The result depends on how the other candidates do",
      },
      mock.scoring.method === "wrongCancelsRight" &&
        typeof mock.scoring.wrongPenalty === "number" && {
          id: "mock.scoring.wrongPenalty",
          statement: `Each wrong answer takes away ${mock.scoring.wrongPenalty} of a right answer's points`,
        },
      mock.scoring.scale !== null && {
        id: "mock.scoring.scale",
        statement: describeScale(mock.scoring.scale),
      },
    ],
    documents,
    passages: uniquePassages([
      ...mock.passages,
      ...mock.scoring.marking.flatMap((row) => row.passages),
    ]),
  });

  // The total adds up the sections' questions, so it reads the lines that count them.
  const total = toFacts({
    claims: [
      mock.totalQuestions !== null && {
        id: "mock.totalQuestions",
        statement: describeQuestionTotal({ mock, total: mock.totalQuestions }),
      },
    ],
    documents,
    passages: uniquePassages([
      ...mock.passages,
      ...keepFound({ found, passages: mock.sections.flatMap((section) => section.passages) }),
    ]),
  });

  const conditions = toFacts({
    claims: [
      mock.timeLimitMinutes !== null && {
        id: "mock.timeLimitMinutes",
        statement: `The exam lasts ${mock.timeLimitMinutes} minutes in total`,
      },
      mock.order !== null && { id: "mock.order", statement: `The exam's order: ${mock.order}` },
      mock.adaptive && {
        id: "mock.adaptive",
        statement: "A later section's questions depend on the results of an earlier one",
      },
    ],
    documents,
    passages: mock.passages,
  });

  return [
    ...scoring,
    ...total,
    ...conditions,
    ...pointsFacts({ documents, found, scoring: mock.scoring }),
    ...sectionFacts({ documents, extraction, found, mock }),
  ];
}

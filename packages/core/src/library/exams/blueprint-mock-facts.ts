import { type BlueprintExtraction } from "@zoonk/ai/tasks/research/extract-exam-blueprint";
import { normalizeString } from "@zoonk/utils/string";
import { isValidDate } from "./blueprint-content";
import { type FactEntry, type FactSource, toFacts } from "./blueprint-fact-claims";
import { type Passage, keepFound, toPartPassages, uniquePassages } from "./blueprint-passages";
import { pointsFacts } from "./blueprint-points-facts";
import { taskFacts } from "./blueprint-task-facts";

type Mock = NonNullable<BlueprintExtraction["mock"]>;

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

/** A part's date is stated on the notice's schedule, so its day claim reads the exam dates' lines. */
function listExamDates({ extraction, found }: Pick<FactSource, "extraction" | "found">) {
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
 * No passage says "day 4", so a part's day is claimed as its date: the date in that place among the
 * exam dates. Excerpts can't show that a list holds every exam date, so no claim says so. Only a
 * reading that gives every part a day, numbered 1 to its count of dates, says which date is which;
 * dates a candidate picks one of are never days of one exam.
 */
function toDateOf({ extraction, found }: Pick<FactSource, "extraction" | "found">) {
  const { days } = listExamDates({ extraction, found });
  const sections = extraction.mock?.sections ?? [];
  const numbered = sections.flatMap((section) => (section.day === null ? [] : [section.day]));

  const isMatched =
    !extraction.edition.oneDatePerCandidate &&
    numbered.length === sections.length &&
    new Set(numbered).size === days.length &&
    numbered.every((day) => day >= 1 && day <= days.length);

  return (day: number | null): string | undefined => {
    if (day === null) {
      return days.length === 1 ? days[0] : undefined;
    }

    return isMatched ? days[day - 1] : undefined;
  };
}

/**
 * The lines of the parts sat on each exam date: a schedule row names one of a day's tests, and the
 * time a sitting starts is often stated with its parts.
 */
export function listSittingPassages(source: FactSource): Map<string, Passage[]> {
  const { extraction, found } = source;
  const dateOf = toDateOf(source);

  return new Map(
    [...Map.groupBy(extraction.mock?.sections ?? [], (section) => dateOf(section.day) ?? "")]
      .filter(([date]) => date !== "")
      .map(([date, parts]) => [
        date,
        keepFound({ found, passages: parts.flatMap((part) => part.passages) }),
      ]),
  );
}

function sectionFacts({
  documents,
  extraction,
  found,
  mock,
}: FactSource & { mock: Mock }): FactEntry[] {
  const examDates = listExamDates({ extraction, found });
  const dateOf = toDateOf({ extraction, found });

  // A one-day exam's day is its own claim, so a notice that never numbers its day keeps the times.
  const isMultiDay = new Set(mock.sections.map((section) => section.day ?? 1)).size > 1;

  return mock.sections.flatMap((section, index) => {
    const id = `mock.sections.${index}`;

    // "Section" reads as a subject area to the check when a notice splits its exam into areas, and
    // "timed" is a detail a part the notice gives no time for doesn't state.
    const kind = section.minutes === null ? "Part" : "Timed part";

    // Parts of one sitting share their paper's name, clock and day. The name alone reads to the
    // check as the whole paper, so the rest of a part's claims name it by its place in the paper
    // ("Часть 1 | 20" supports part 1's 20 questions).
    const paper = mock.sections.filter(
      (other) => other.name === section.name && other.day === section.day,
    );

    const sitting = `${kind} of the exam "${section.name}"`;

    const name =
      paper.length > 1
        ? `${kind} ${paper.indexOf(section) + 1} of ${paper.length} of the exam "${section.name}"`
        : sitting;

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

    const day =
      section.day === null ? null : `on ${dateOf(section.day) ?? `exam day ${section.day}`}`;

    const dayClaims = toFacts({
      claims: [
        section.minutes !== null && {
          id: `${id}.minutes`,
          statement: `${sitting}${isMultiDay && day ? ` ${day}` : ""} lasts ${section.minutes} minutes`,
        },
        day !== null && { id: `${id}.day`, statement: `${sitting} takes place ${day}` },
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
        typeof section.modules === "number" &&
          section.modules > 1 && {
            id: `${id}.modules`,
            statement: `${name} is given in ${section.modules} separately timed modules of equal length`,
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

    return [
      ...claims,
      ...dayClaims,
      ...taskFacts({ documents, extraction, found, id, name, passages, section }),
    ];
  });
}

function tableFacts({ documents, exam, extraction, found }: FactSource): FactEntry[] {
  const table = extraction.mock?.scoring.scale?.table;

  if (
    !table ||
    !exam ||
    table.year !== extraction.edition.year ||
    table.rawMax !== table.scores.length - 1 ||
    keepFound({ found, passages: table.passages }).length !== table.passages.length ||
    !table.passages.every(({ document }) => {
      const source = documents[document - 1];
      return source?.official && source.text;
    })
  ) {
    return [];
  }

  const scores = table.scores.map((score, raw) => `${raw} → ${score}`).join(", ");

  return toFacts({
    claims: [
      {
        id: "mock.scoring.scale.table",
        statement: `The ${table.year} paper for "${exam}" converts total raw points out of ${table.rawMax} to reported scores as follows: ${scores}`,
      },
    ],
    documents,
    passages: table.passages,
  });
}

export function mockFacts(source: FactSource): FactEntry[] {
  const { documents, extraction, found } = source;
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
        statement:
          "The exam is adaptive: which questions a later module or section asks depends on how the candidate did on an earlier one",
      },
    ],
    documents,
    passages: mock.passages,
  });

  return [
    ...scoring,
    ...tableFacts(source),
    ...total,
    ...conditions,
    ...pointsFacts({ documents, found, scoring: mock.scoring }),
    ...sectionFacts({ documents, extraction, found, mock }),
  ];
}

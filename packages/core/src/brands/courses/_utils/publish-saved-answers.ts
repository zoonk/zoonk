import { normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { and, or, prisma } from "@zoonk/db";
import { COMPANY_WRITER } from "../../../library/courses/whole-course";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { type SentDraft } from "../lesson-draft-contract";
import { toAnswerKey } from "../saved-answer";
import { NOTHING, type Part } from "./publish-part";

type SentAnswer = SentDraft["answers"][number];

/** By the words as they're stored, whatever way someone typed them. */
function toRowKey(
  placeId: string,
  asked: { kind: "buddy"; suggestion: string } | { kind: "answer"; words: string },
) {
  return asked.kind === "buddy"
    ? [placeId, asked.kind, asked.suggestion].join("|")
    : [placeId, asked.kind, normalizeTypedAnswer(asked.words)].join("|");
}

/** An answer people get back now, whichever table keeps it. */
type Row = {
  field: "answer" | "explanation";
  id: string;
  model: "AnswerExplanation" | "TutorSharedAnswer";
  placeId: string;
  text: string;
};

type Place = { id: string; kind: "question" | "screen" };

/** `places` are this lesson's own. What our AI explained for what someone typed isn't told. */
async function readRows(places: readonly Place[]) {
  const idsOf = (kind: Place["kind"]) =>
    places.flatMap((place) => (place.kind === kind ? [place.id] : []));

  const [explanations, buddy] = await Promise.all([
    prisma.orm.public.AnswerExplanation.where((row) =>
      and(
        or(row.stepId.in(idsOf("screen")), row.itemId.in(idsOf("question"))),
        row.model.eq(COMPANY_WRITER),
      ),
    ).all(),
    prisma.orm.public.TutorSharedAnswer.where((row) => row.stepId.in(idsOf("screen"))).all(),
  ]);

  return new Map<string, Row>([
    ...explanations.map(({ explanation, id, itemId, normalizedAnswer, stepId }) => {
      const placeId = stepId ?? itemId ?? "";

      return [
        [placeId, "answer", normalizedAnswer].join("|"),
        { field: "explanation", id, model: "AnswerExplanation", placeId, text: explanation },
      ] as const;
    }),
    ...buddy.map(
      ({ answer, id, stepId, suggestion }) =>
        [
          toRowKey(stepId, { kind: "buddy", suggestion }),
          { field: "answer", id, model: "TutorSharedAnswer", placeId: stepId, text: answer },
        ] as const,
    ),
  ]);
}

/** One answer someone wrote, changed or took out, with what does that where it is. */
export type AnswerChange = {
  asked: SentAnswer["asked"];
  change: Part["fixes"][number]["changes"][number];
  place: Place;
  seen: Part["seen"];
  text: string | null;
  /** What it said there, or null where nothing did. */
  was: string | null;
};

function toAdded(asked: SentAnswer["asked"], { id, kind }: Place, text: string) {
  if (asked.kind === "buddy") {
    return {
      create: { answer: text, stepId: id, suggestion: asked.suggestion },
      model: "TutorSharedAnswer",
    };
  }

  return {
    create: {
      answer: asked.words,
      explanation: text,
      ...(kind === "screen" ? { stepId: id } : { itemId: id }),
    },
    model: "AnswerExplanation",
  };
}

function toChange({
  asked,
  place,
  row,
  text,
}: {
  asked: SentAnswer["asked"];
  place: Place;
  row: Row | undefined;
  text: string | null;
}): AnswerChange {
  const base = { asked, place, text, was: row?.text ?? null };

  if (!row) {
    return { ...base, change: toAdded(asked, place, text ?? ""), seen: [] };
  }

  const { field, id, model } = row;

  return {
    ...base,
    change: text === null ? { id, model, remove: true } : { id, model, set: { [field]: text } },
    seen: [{ field, id, value: row.text }],
  };
}

/** What someone gets back on a screen or a practice question, by the id each has now. */
export async function readAnswers({
  draft: { answers },
  findId,
  findQuestion,
}: {
  draft: SentDraft;
  findId: (id: string) => string | null;
  findQuestion: (id: string) => { id: string } | undefined;
}): Promise<{ changes: AnswerChange[]; kept: string[] }> {
  if (answers.length === 0) {
    return { changes: [], kept: [] };
  }

  const findPlace = ({ placeId }: SentAnswer): Place | undefined => {
    const screenId = findId(placeId);
    const question = screenId ? undefined : findQuestion(placeId);

    return screenId
      ? { id: screenId, kind: "screen" }
      : question && { id: question.id, kind: "question" };
  };

  const rows = await readRows(answers.flatMap((answer) => findPlace(answer) ?? []));

  const read = answers.map((answer) => {
    const { asked, placeId, text, was } = answer;
    const place = findPlace(answer);
    const row = place && rows.get(toRowKey(place.id, asked));
    const now = row?.text ?? null;

    // They deleted what's gone already, or two people wrote the same.
    if (text === now) {
      return { changes: [], kept: [] };
    }

    return place && now === was
      ? { changes: [toChange({ asked, place, row, text })], kept: [] }
      : { changes: [], kept: [toAnswerKey(placeId, asked)] };
  });

  return {
    changes: read.flatMap(({ changes }) => changes),
    kept: read.flatMap(({ kept }) => kept),
  };
}

/** The same answers written together with the screen or the question they're on. */
export function toSeenAnswers(answers: readonly AnswerChange[]): Part["seen"] {
  return answers.map(({ asked, place, was }) => ({
    field: toAnswerKey("", asked),
    id: place.id,
    value: was,
  }));
}

/** One change is about one thing, the lesson or a practice question, and adding something is its own. */
export function toAnswerPart(answers: readonly AnswerChange[]): Part {
  const isNew = ({ change }: AnswerChange) => "create" in change;

  const byPlace = Map.groupBy(
    answers.filter((answer) => !isNew(answer)),
    ({ place }) => (place.kind === "question" ? place.id : "lesson"),
  );

  return {
    fixes: [
      ...[...byPlace.values()].map((group) => ({ changes: group.map(({ change }) => change) })),
      ...answers.filter((answer) => isNew(answer)).map(({ change }) => ({ changes: [change] })),
    ],
    kept: [],
    seen: answers.flatMap(({ seen }) => seen),
  };
}

/** What the buddy drew that they deleted. One that's gone already needs nothing. */
export async function readDrawings({
  deletedDrawings,
  lessonId,
}: SentDraft): Promise<{ id: string; screenId: string }[]> {
  const drawings = await prisma.orm.public.TutorFigure.where({ status: "ready" })
    .where((figure) =>
      and(figure.id.in(deletedDrawings), figure.step.some({ lessonId, ...CURRENT_STEPS })),
    )
    .select("id", "stepId")
    .all();

  return drawings.map(({ id, stepId }) => ({ id, screenId: stepId }));
}

/** What review and progress call what the lesson teaches. */
export async function readTopics({
  draft: { topics },
  skillIds,
}: {
  draft: SentDraft;
  skillIds: readonly string[];
}): Promise<Part> {
  const ids = topics.flatMap(({ id }) => (skillIds.includes(id) ? [id] : []));
  const skills = await prisma.orm.public.Skill.where((row) => row.id.in(ids)).all();

  const parts = topics.map(({ id, text, was }): Part => {
    const skill = skills.find((row) => row.id === id);

    if (skill?.name === text) {
      return NOTHING;
    }

    return skill?.name === was
      ? {
          fixes: [{ changes: [{ id, model: "Skill", set: { name: text } }] }],
          kept: [],
          seen: [{ field: "name", id, value: was }],
        }
      : { ...NOTHING, kept: [id] };
  });

  return {
    fixes: parts.flatMap(({ fixes }) => fixes),
    kept: parts.flatMap(({ kept }) => kept),
    seen: parts.flatMap(({ seen }) => seen),
  };
}

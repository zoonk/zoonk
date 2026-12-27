import "server-only";
import { type DrawnLesson, type DrawnTry } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type StepKind } from "@zoonk/db";
import { getOptionId, shuffleAnswerOptions } from "../_utils/answer-options";
import { type SavedLessonMap } from "../lessons/lesson-map";
import { type StepContentByKind } from "../steps/contract/step-contract";
import { type DrawingArea } from "./drawing-contract";
import { fitsRule, placesFrom } from "./drawing-rules";
import { type DrawnExplanation } from "./drawn-contract";
import { type PackedDrawing } from "./pack-drawing";
import {
  type DrawingState,
  type RecordedDrawing,
  type RecordedPlace,
  lastPicture,
  placeAt,
  stateKey,
} from "./program/record-drawing";
import { wordsOfDrawn } from "./words-of-drawn";

export type DrawnScreenToSave = {
  [Kind in "activity" | "check" | "explanation" | "hook"]: {
    content: StepContentByKind[Kind];
    /** The map's idea the screen teaches. Null on a question, whose idea would answer it. */
    ideaIndex: number | null;
    kind: Kind & StepKind;
  };
}["activity" | "check" | "explanation" | "hook"];

export type LessonParts = {
  drawing: RecordedDrawing;
  drawingId: string;
  lesson: DrawnLesson;
  packed: PackedDrawing;
  /** Which part of the drawing shows each case, by its id. */
  parts: Readonly<Record<string, DrawingArea>>;
};

/** Plurals and accents aside, so "bactérias" in the text finds "bactéria" on the drawing. */
function plainWord(word: string): string {
  return word
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .replaceAll(/(?<=\p{L}{3})(?:es|s)(?=\s|$)/gu, "");
}

function boldWords(text: string): string[] {
  return [...text.matchAll(/\*\*(?<word>[^*]+)\*\*/gu)].map(({ groups }) => groups?.word ?? "");
}

function createReader({ drawing, drawingId, packed }: LessonParts) {
  const placeIndex = (state: DrawingState): number => {
    const index = packed.placeOf.get(stateKey({ ...drawing.start, ...state }));

    if (index === undefined) {
      throw new Error(`The drawing has no place ${JSON.stringify(state)}`);
    }

    return index;
  };

  return {
    drawingId,
    /** The words of a picture that a text sets in bold. */
    marks: (text: string, state: DrawingState, isLast = false): string[] => {
      const place = placeAt(drawing, state);
      const picture = place && (isLast ? lastPicture(place) : place.picture);
      const words = boldWords(text).map((word) => plainWord(word));

      if (picture === null || picture === undefined || words.length === 0) {
        return [];
      }

      return (packed.book.pictures[picture]?.shapes ?? []).flatMap((index) => {
        const shape = packed.book.shapes[index];
        return shape?.kind === "text" && words.includes(plainWord(shape.text)) ? [shape.id] : [];
      });
    },
    placeIndex,
    placesOf: (places: readonly RecordedPlace[]) => places.map(({ state }) => placeIndex(state)),
  };
}

type Reader = ReturnType<typeof createReader>;

/** The first answer that fits a place is the one it gets, as the writer listed them. */
function toTry({
  drawing,
  one,
  reader,
}: {
  drawing: RecordedDrawing;
  one: DrawnTry;
  reader: Reader;
}): DrawnExplanation {
  if (!drawing.action) {
    throw new Error("The drawing has no button");
  }

  const places = placesFrom({ drawing, only: one.only, start: one.start });
  const working = places.filter((place) => fitsRule(one.works.when, place));

  const misses = one.misses.map(({ line, when, word }, index) => {
    const own = places.filter(
      (place) =>
        !working.includes(place) &&
        fitsRule(when, place) &&
        !one.misses.slice(0, index).some((earlier) => fitsRule(earlier.when, place)),
    );

    return { line, places: reader.placesOf(own), word };
  });

  return {
    ask: one.ask,
    drawing: reader.drawingId,
    kind: "try",
    misses: misses.filter((miss) => miss.places.length > 0),
    ...(one.only && { moves: one.only }),
    ...(one.other && { other: { line: one.other.line, word: one.other.word } }),
    press: drawing.action,
    start: reader.placeIndex(one.start),
    ...(one.surprise && { surprise: true as const }),
    ...(one.text && { text: one.text }),
    works: { line: one.works.line, places: reader.placesOf(working), word: one.works.word },
  };
}

function toExplanation({
  drawn,
  ideaIndex,
  title,
}: {
  drawn: DrawnExplanation;
  ideaIndex: number;
  title: string;
}): DrawnScreenToSave {
  return { content: { drawn, text: wordsOfDrawn(drawn), title }, ideaIndex, kind: "explanation" };
}

function wholePanel({ book }: PackedDrawing): DrawingArea {
  return { height: book.height, width: book.width, x: 0, y: 0 };
}

function groupId(index: number): string {
  return `ending-${String(index + 1)}`;
}

function itemId(index: number): string {
  return `situation-${String(index + 1)}`;
}

function toBoard({
  lesson,
  packed,
  parts,
  reader,
}: LessonParts & { reader: Reader }): DrawnScreenToSave[] {
  const { question } = lesson;

  if (!question) {
    return [];
  }

  const caseOf = (id: string) => {
    const found = lesson.cases.find((one) => one.id === id);

    if (!found) {
      throw new Error(`The lesson has no case ${id}`);
    }

    return found;
  };

  return [
    {
      content: {
        check: { explanation: question.explanation, kind: "interaction" },
        fields: {
          drawn: {
            asks: question.put.map(({ ask, shows }, index) => ({
              ask,
              icon: shows.icon,
              itemId: itemId(index),
            })),
            drawing: reader.drawingId,
            endings: question.places.map((place, index) => ({
              groupId: groupId(index),
              part: parts[place.case] ?? wholePanel(packed),
              place: reader.placeIndex(caseOf(place.case).state),
            })),
            kind: "endings",
          },
          groups: question.places.map((place, index) => ({
            id: groupId(index),
            label: place.text,
            rule:
              lesson.map.names.find((name) => name.case === place.case)?.line ||
              caseOf(place.case).name,
          })),
          items: question.put.map(({ at, shows, why }, index) => ({
            groupId: groupId(at),
            id: itemId(index),
            text: shows.text,
            why,
          })),
        },
        prompt: question.text || (question.put[0]?.ask ?? lesson.title),
        template: "categorize",
      },
      ideaIndex: null,
      kind: "activity",
    },
  ];
}

function toExamQuestions({ questions = [] }: DrawnLesson): DrawnScreenToSave[] {
  return questions.map(({ answers, ask, text }) => ({
    content: {
      basis: null,
      context: text,
      options: shuffleAnswerOptions(
        answers.map((answer) => ({
          isCorrect: answer.right,
          reason: answer.why,
          text: answer.text,
        })),
      ).map((option, index) => ({ ...option, id: getOptionId(index) })),
      question: ask,
    },
    ideaIndex: null,
    kind: "check",
  }));
}

/**
 * A written lesson on its drawing, as the screens a lesson saves. Both passed their checks, so what
 * doesn't fit here is a fault of ours and throws.
 */
export function toDrawnScreens(input: LessonParts): DrawnScreenToSave[] {
  const { drawing, lesson } = input;
  const reader = createReader(input);
  const last = lesson.ideas.length - 1;

  return [
    {
      content: {
        drawn: { kind: "pictures", pictures: lesson.opening.picture },
        text: lesson.opening.text,
        variant: "text",
      },
      ideaIndex: null,
      kind: "hook",
    },
    toExplanation({
      drawn: { kind: "uses", rows: lesson.uses.rows, text: lesson.uses.text },
      ideaIndex: 0,
      title: lesson.uses.title,
    }),
    ...lesson.first.map(({ state, text, title }) =>
      toExplanation({
        drawn: {
          drawing: reader.drawingId,
          kind: "still",
          marks: reader.marks(text, state),
          place: reader.placeIndex(state),
          text,
        },
        ideaIndex: 1,
        title,
      }),
    ),
    ...lesson.cases.map(({ after, name, press, start, state, text, title }) =>
      toExplanation({
        drawn: {
          after,
          afterMarks: reader.marks(`${text} ${after}`, state, true),
          drawing: reader.drawingId,
          kind: "watch",
          marks: reader.marks(text, start ?? state),
          place: reader.placeIndex(state),
          press,
          start: reader.placeIndex(start ?? state),
          text,
          word: name,
        },
        ideaIndex: last - 1,
        title,
      }),
    ),
    ...lesson.practice.map((one) =>
      toExplanation({
        drawn: toTry({ drawing, one, reader }),
        ideaIndex: last,
        title: one.works.word,
      }),
    ),
    ...toBoard({ ...input, reader }),
    ...toExamQuestions(lesson),
  ];
}

/** `iconIds` are the icons that exist, by name. */
export function toDrawnMap({
  iconIds,
  lesson,
  packed,
  parts,
  ...rest
}: LessonParts & { iconIds: Readonly<Record<string, string>> }): SavedLessonMap {
  const reader = createReader({ ...rest, lesson, packed, parts });
  const caseIdea = lesson.ideas.length - 2;

  const cases = lesson.map.names.flatMap(({ case: id, line, realName, word }) => {
    const one = lesson.cases.find((each) => each.id === id);

    return one
      ? [
          {
            ...(line && { line }),
            part: parts[id] ?? wholePanel(packed),
            place: reader.placeIndex(one.state),
            ...(realName && { realName }),
            word,
          },
        ]
      : [];
  });

  return {
    ideas: lesson.ideas.map(({ about, icon, label, text }, index) => ({
      about,
      ...(index === caseIdea && { cases }),
      ...(iconIds[icon] && { iconId: iconIds[icon] }),
      label,
      text,
    })),
    shape: "hub",
    what: lesson.map.what,
  };
}

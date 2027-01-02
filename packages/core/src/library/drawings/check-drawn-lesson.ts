import "server-only";
import { type LessonEnding } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type ContentStage } from "@zoonk/db/enums";
import { checkTry } from "./check-drawn-try";
import {
  checkExamQuestions,
  checkNewNames,
  checkStart,
  checkWrittenQuestions,
} from "./check-lesson-words";
import {
  type DrawnLessonProblems,
  type Notes,
  checkState,
  createNotes,
} from "./drawn-lesson-notes";
import {
  type DrawingState,
  type RecordedDrawing,
  lastPicture,
  placeAt,
} from "./program/record-drawing";

/** One that's only a practice's surprise isn't a case, and the note alone has to say what's there to name. */
function noCase(id: string, cases: DrawnLesson["cases"]): string {
  return `no case called ${id}: the cases are ${cases.map((one) => one.id).join(", ")}`;
}

function checkTold(
  { cases, first }: DrawnLesson,
  { drawing, notes }: { drawing: RecordedDrawing; notes: Notes },
): void {
  for (const [index, { state, text, title }] of first.entries()) {
    const where = `first[${String(index)}]`;
    notes.fits(`${where}.title`, title, "title");
    notes.fits(`${where}.text`, text, "fact");
    checkNewNames(where, text, notes);
    checkState({ drawing, notes, where: `${where}.state` }, state);
  }

  for (const [index, one] of cases.entries()) {
    const where = `cases[${String(index)}]`;
    notes.fits(`${where}.title`, one.title, "title");
    notes.fits(`${where}.text`, one.text, "case");
    notes.fits(`${where}.after`, one.after, "after");
    notes.fits(`${where}.press`, one.press, "press");
    notes.fits(`${where}.name`, one.name, "word");
    checkNewNames(where, `${one.text} ${one.after}`, notes);

    checkState({ drawing, notes, where: `${where}.state` }, one.state);

    if (one.start) {
      checkState({ drawing, notes, where: `${where}.start` }, one.start);
    }
  }
}

function checkQuestion(
  { cases, question }: DrawnLesson,
  { drawing, icons, notes }: { drawing: RecordedDrawing; icons: ReadonlySet<string>; notes: Notes },
): void {
  const { fits, hint, note } = notes;

  if (!question) {
    note("question", "is missing");
    return;
  }

  fits("question.explanation", question.explanation, "explanation");

  const ends = question.places.map((place, index) => {
    const where = `question.places[${String(index)}]`;
    const one = cases.find(({ id }) => id === place.case);
    const at = one && placeAt(drawing, one.state);
    fits(`${where}.text`, place.text, "place");

    if (!one) {
      note(where, noCase(place.case, cases));
    }

    if (!question.put.some((each) => each.at === index)) {
      note("question.put", `nothing goes on place ${String(index)}`);
    }

    return at ? lastPicture(at) : null;
  });

  if (new Set(ends).size !== ends.length) {
    note("question.places", "two of them have the same drawing");
  }

  for (const [index, { ask, at, shows, why }] of question.put.entries()) {
    const where = `question.put[${String(index)}]`;
    fits(`${where}.ask`, ask, "situationAsk");
    fits(`${where}.shows.text`, shows.text, "situation");
    fits(`${where}.why`, why, "why");

    if (!icons.has(shows.icon)) {
      hint(`${where}.shows.icon`, `there's no icon called “${shows.icon}”`);
    }

    if (at >= question.places.length) {
      note(`${where}.at`, "isn't one of the places");
    }
  }

  if (question.put.every(({ at }, index) => at === index)) {
    hint("question.put", "comes in the places' own order");
  }
}

function checkEnding(
  lesson: DrawnLesson,
  {
    ending,
    ...shown
  }: { drawing: RecordedDrawing; ending: LessonEnding; icons: ReadonlySet<string>; notes: Notes },
): void {
  const { notes } = shown;

  switch (ending) {
    case "choices":
      checkExamQuestions(lesson, notes);
      break;
    case "endings":
      checkQuestion(lesson, shown);
      break;
    case "written":
      checkWrittenQuestions(lesson, notes);
      break;
    default:
      ending satisfies never;
  }
}

function checkMap({ cases, map }: DrawnLesson, { fits, note }: Notes): void {
  fits("map.what", map.what, "what");

  for (const { id } of cases) {
    if (!map.names.some((name) => name.case === id)) {
      note("map.names", `“${id}” is missing`);
    }
  }

  for (const [index, { case: id, line, realName, word }] of map.names.entries()) {
    const where = `map.names[${String(index)}]`;
    fits(`${where}.word`, word, "word");
    fits(`${where}.realName`, realName, "name");
    fits(`${where}.line`, line, "mapLine");

    if (!cases.some((one) => one.id === id)) {
      note(where, noCase(id, cases));
    }
  }
}

/** Every state a lesson opens its drawing at, so its places are recorded with the rest. */
export function statesOf({ cases, first, practice }: DrawnLesson): DrawingState[] {
  return [
    ...first.map(({ state }) => state),
    ...cases.flatMap(({ start, state }) => (start ? [start, state] : [state])),
    ...practice.map(({ start }) => start),
  ];
}

/**
 * What code can say about a lesson's words before anyone reads them. It knows every place of the
 * drawing, so it knows whether each screen can be shown and each try has an answer.
 */
export function checkDrawnLesson({
  drawing,
  icons,
  ending,
  language,
  lesson,
  stage,
}: {
  drawing: RecordedDrawing;
  icons: ReadonlySet<string>;
  ending: LessonEnding;
  language: string;
  lesson: DrawnLesson;
  stage?: ContentStage | null;
}): DrawnLessonProblems {
  const notes = createNotes({ language, stage });
  const canBeSet = Object.values(drawing.places).some(({ moves }) => moves.length > 0);

  checkStart(lesson, { icons, notes });
  checkTold(lesson, { drawing, notes });

  if (canBeSet && lesson.practice.length === 0) {
    notes.note(
      "practice",
      "is empty, and something on the drawing can be set: two to four screens",
    );
  }

  for (const [index, one] of lesson.practice.entries()) {
    checkTry({ drawing, index, one, total: lesson.practice.length }, notes);
  }

  checkEnding(lesson, { drawing, ending, icons, notes });

  checkMap(lesson, notes);

  return notes.problems;
}

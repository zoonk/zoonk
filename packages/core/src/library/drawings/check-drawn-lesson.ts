import "server-only";
import { type LessonEnding } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-prompt";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { says } from "../_utils/option-checks";
import { checkTry } from "./check-drawn-try";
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

/** Its map has a part for what it's for, what to know first, the cases and doing it yourself. */
const MAP_PARTS = 4;

function checkIcons(lesson: DrawnLesson, icons: ReadonlySet<string>, { hint }: Notes): void {
  const named = [
    ...lesson.opening.picture.map(({ icon }, index) => [`opening.picture[${String(index)}]`, icon]),
    ...lesson.uses.rows.map(({ icon }, index) => [`uses.rows[${String(index)}]`, icon]),
    ...lesson.ideas.map(({ icon }, index) => [`ideas[${String(index)}]`, icon]),
    ...(lesson.question?.put ?? []).map(({ shows }, index) => [
      `question.put[${String(index)}].shows`,
      shows.icon,
    ]),
  ] as const;

  for (const [where, icon] of named) {
    if (icon !== undefined && !icons.has(icon)) {
      hint(`${where}.icon`, `there's no icon called “${icon}”`);
    }
  }

  const sideBySide = [
    ["ideas", lesson.ideas],
    ["opening.picture", lesson.opening.picture],
    ["uses.rows", lesson.uses.rows],
  ] as const;

  for (const [where, pictures] of sideBySide) {
    const names = pictures.map(({ icon }) => icon);

    for (const [index, icon] of names.entries()) {
      if (icon !== undefined && names.indexOf(icon) !== index) {
        hint(`${where}[${String(index)}].icon`, `“${icon}” is already beside it`);
      }
    }
  }
}

function checkOpening(
  { first, ideas, opening, uses }: DrawnLesson,
  { fits, hint, note }: Notes,
): void {
  const parts = first.length > 0 ? MAP_PARTS : MAP_PARTS - 1;

  if (ideas.length !== parts) {
    note(
      "ideas",
      `${String(ideas.length)}, not ${String(parts)}: what it's for${first.length > 0 ? ", what to know first" : ""}, the cases and doing it yourself`,
    );
  }

  for (const [index, { about, label, text }] of ideas.entries()) {
    fits(`ideas[${String(index)}].label`, label, "label");
    fits(`ideas[${String(index)}].about`, about, "about");
    fits(`ideas[${String(index)}].text`, text, "idea");
  }

  fits("opening.text", opening.text, "opening");
  fits("uses.text", uses.text, "uses");

  if (!/\*\*.+\*\*/u.test(opening.text)) {
    hint("opening.text", "doesn't have the idea's name in bold");
  }

  for (const [index, { does, name }] of uses.rows.entries()) {
    fits(`uses.rows[${String(index)}].name`, name, "name");
    fits(`uses.rows[${String(index)}].does`, does, "does");
  }
}

/** Two new names on one screen are one too many, and the drawing marks only the bold one. */
function checkNewNames(where: string, text: string, { hint }: Notes): void {
  if ((text.match(/\*\*[^*]+\*\*/gu) ?? []).length > 1) {
    hint(where, "more than one new name in bold on a screen");
  }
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
  { drawing, notes }: { drawing: RecordedDrawing; notes: Notes },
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
      note(where, `no case called ${place.case}`);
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

    if (at >= question.places.length) {
      note(`${where}.at`, "isn't one of the places");
    }
  }

  if (question.put.every(({ at }, index) => at === index)) {
    hint("question.put", "comes in the places' own order");
  }
}

function checkExamQuestions({ questions = [] }: DrawnLesson, { note }: Notes): void {
  if (questions.length === 0) {
    note("questions", "is missing");
  }

  for (const [index, { answers }] of questions.entries()) {
    if (answers.filter(({ right }) => right).length !== 1) {
      note(`questions[${String(index)}].answers`, "needs exactly one right answer");
    }
  }
}

function checkWrittenQuestions({ written = [] }: DrawnLesson, { fits, hint, note }: Notes): void {
  if (written.length === 0) {
    note("written", "is missing");
  }

  for (const [index, { answer, ask, text, why }] of written.entries()) {
    const where = `written[${String(index)}]`;
    fits(`${where}.answer`, answer, "answer");
    fits(`${where}.ask`, ask, "ask");
    fits(`${where}.why`, why, "why");

    if (!answer.trim()) {
      note(`${where}.answer`, "is empty");
    }

    if (says({ accepted: answer, sample: `${text} ${ask}` })) {
      hint(where, `“${answer}” is already written in its own case or command`);
    }
  }
}

function checkEnding(
  lesson: DrawnLesson,
  { drawing, ending, notes }: { drawing: RecordedDrawing; ending: LessonEnding; notes: Notes },
): void {
  switch (ending) {
    case "choices":
      checkExamQuestions(lesson, notes);
      break;
    case "endings":
      checkQuestion(lesson, { drawing, notes });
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
      note(where, `no case called ${id}`);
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
}: {
  drawing: RecordedDrawing;
  icons: ReadonlySet<string>;
  ending: LessonEnding;
  language: string;
  lesson: DrawnLesson;
}): DrawnLessonProblems {
  const notes = createNotes(language);
  const canBeSet = Object.values(drawing.places).some(({ moves }) => moves.length > 0);

  checkIcons(lesson, icons, notes);
  checkOpening(lesson, notes);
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

  checkEnding(lesson, { drawing, ending, notes });

  checkMap(lesson, notes);

  return notes.problems;
}

import "server-only";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { says } from "../_utils/option-checks";
import { type Notes } from "./drawn-lesson-notes";

type LessonStart = Pick<DrawnLesson, "ideas" | "opening" | "uses"> & { first: readonly unknown[] };
type LessonEnd = Pick<DrawnLesson, "questions" | "written">;

/** Its map has a part for what it's for, what to know first, the cases and doing it yourself. */
const MAP_PARTS = 4;

/** Whether each picture exists, and says something the one beside it doesn't. */
export function checkRow({
  icons,
  notes: { hint },
  pictures,
  where,
}: {
  icons: ReadonlySet<string>;
  notes: Notes;
  pictures: readonly { icon: string }[];
  where: string;
}): void {
  const names = pictures.map(({ icon }) => icon);

  for (const [index, icon] of names.entries()) {
    if (!icons.has(icon)) {
      hint(`${where}[${String(index)}].icon`, `there's no icon called “${icon}”`);
    }

    if (names.indexOf(icon) !== index) {
      hint(`${where}[${String(index)}].icon`, `“${icon}” is already beside it`);
    }
  }
}

/** The words before anything is shown, and the map's parts, which every lesson has. */
export function checkStart(
  { first, ideas, opening, uses }: LessonStart,
  { icons, notes }: { icons: ReadonlySet<string>; notes: Notes },
): void {
  const { fits, hint, note } = notes;

  checkRow({ icons, notes, pictures: ideas, where: "ideas" });
  checkRow({ icons, notes, pictures: opening.picture, where: "opening.picture" });
  checkRow({ icons, notes, pictures: uses.rows, where: "uses.rows" });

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

/** With two answers it's a statement to judge, one exam's layout, and learners of every exam share the lesson. */
const FEWEST_ANSWERS = 3;

/** Two new names on one screen are one too many, and a drawing marks only the bold one. */
export function checkNewNames(where: string, text: string, { hint }: Notes): void {
  if ((text.match(/\*\*[^*]+\*\*/gu) ?? []).length > 1) {
    hint(where, "more than one new name in bold on a screen");
  }
}

export function checkExamQuestions({ questions = [] }: LessonEnd, { note }: Notes): void {
  if (questions.length === 0) {
    note("questions", "is missing");
  }

  for (const [index, { answers }] of questions.entries()) {
    if (answers.filter(({ right }) => right).length !== 1) {
      note(`questions[${String(index)}].answers`, "needs exactly one right answer");
    }

    if (answers.length < FEWEST_ANSWERS) {
      note(
        `questions[${String(index)}].answers`,
        "only two, so it's a statement to judge: ask a question with four answers",
      );
    }
  }
}

export function checkWrittenQuestions(
  { written = [] }: LessonEnd,
  { fits, hint, note }: Notes,
): void {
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

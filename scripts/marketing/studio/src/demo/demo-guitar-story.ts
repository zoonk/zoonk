import "server-only";
import {
  type InstrumentLesson,
  buildInstrumentCourse,
} from "@zoonk/core/library/instruments/instrument-course-content";
import { playFieldsSchema } from "@zoonk/core/library/instruments/play-contract";
import { scorePlay } from "@zoonk/core/library/instruments/score-play";
import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type DemoLessonStory } from "./demo-exam-lesson";

/** How many notes of the tune are already ticked, which leaves one with a finger on the neck. */
const HEARD_NOTES = 3;

/** A lesson of the guitar's own course, in the visitor's language. */
async function findGuitarLesson(key: string): Promise<InstrumentLesson> {
  const course = buildInstrumentCourse({ instrument: "guitar", language: await getAppLocale() });

  const lesson = course?.chapters
    .flatMap((chapter) => chapter.lessons)
    .find((item) => item.key === key);

  if (!lesson) {
    throw new Error(`The guitar's course has no lesson ${key}`);
  }

  return lesson;
}

function toTutor({ canDo, skill, title }: InstrumentLesson) {
  return { deeper: skill, example: canDo, simpler: title };
}

/** The first tune, its opening notes heard. */
export async function getGuitarLesson(): Promise<DemoLessonStory> {
  const lesson = await findGuitarLesson("mary-had-a-little-lamb");
  const set = lesson.steps.find((step) => step.kind === "activity");
  const content = set && parseStepContent("activity", set.content);

  if (content?.template !== "play") {
    throw new Error("The guitar's first tune has no set to play");
  }

  const { parts, ...fields } = playFieldsSchema.parse(content.fields);
  const tune = { ...fields, parts: parts.filter((part) => part.title).slice(-1) };

  const playedNotes = scorePlay(tune)
    ?.parts.flatMap((part) => part.steps)
    .flatMap((step) => (step.kind === "note" ? [step.midi] : []))
    .slice(0, HEARD_NOTES);

  return {
    playedNotes,
    presses: 1,
    steps: [{ content: { ...content, fields: tune }, kind: "activity" }],
    title: lesson.title,
    tutor: toTutor(lesson),
  };
}

/** How to hold it, the first screen of the first lesson. */
export async function getGuitarHoldLesson(): Promise<DemoLessonStory> {
  const lesson = await findGuitarLesson("first-notes");
  const [hold] = lesson.steps;

  if (!hold?.picture) {
    throw new Error("The guitar's first lesson has no picture of how to hold it");
  }

  const { height, url, width } = hold.picture;
  const { image } = parseStepContent("explanation", hold.content);

  return {
    steps: [
      {
        content: hold.content,
        image: { alt: image?.alt ?? lesson.title, height, id: "guitar", url, width },
        kind: "explanation",
      },
    ],
    title: lesson.title,
    tutor: toTutor(lesson),
  };
}

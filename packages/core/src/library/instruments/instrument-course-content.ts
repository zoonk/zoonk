import { createHash } from "node:crypto";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { validateActivity } from "../activities/validate-activity";
import { parseStepContent } from "../steps/contract/step-contract";
import { type LessonWords, type MethodLesson, type MethodPart, type MethodWords } from "./contract";
import { findInstrument } from "./find-instrument";
import { type InstrumentPicture, findInstrumentPicture } from "./instrument-pictures";
import { listLessonPictures } from "./lesson-pictures";
import { type LessonKey } from "./method/lesson-keys";
import { methodOf } from "./method/method-of";
import { type InstrumentId, type PlayFields } from "./play-contract";
import { methodWords } from "./words/method-words";

type LessonStep = {
  content: object;
  kind: "activity" | "explanation";
  picture?: InstrumentPicture;
};

export type InstrumentLesson = {
  canDo: string;
  key: string;
  /** Names in the icon library, best first: its cover shows the first one that's drawn. */
  pictures: readonly string[];
  /** What the stage it starts is called, where its chapter makes more than one. */
  setTitle: string | null;
  skill: string;
  steps: LessonStep[];
  title: string;
  /** Changes with anything the lesson says or plays. */
  version: string;
};

export type InstrumentChapter = {
  description: string;
  key: MethodLesson["chapter"];
  lessons: InstrumentLesson[];
  title: string;
};

export type InstrumentCourseContent = {
  chapters: InstrumentChapter[];
  description: string;
  title: string;
  version: string;
};

const VERSION_LENGTH = 16;

/** A plan opens on a stage of two lessons, so its first chapter makes two, and these start the second. */
const SECOND_STAGE_STARTS = new Set<LessonKey>(["jump", "third-note"]);

function versionOf(content: unknown): string {
  return `method:${createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, VERSION_LENGTH)}`;
}

/** The parts as a set plays them, a tune under its name in the course's language. */
export function toPlayFields({
  instrument,
  parts,
  words,
}: {
  instrument: InstrumentId;
  parts: readonly MethodPart[];
  words: Pick<MethodWords, "tunes">;
}): PlayFields {
  return {
    instrument,
    parts: parts.map(({ tune, ...part }) => {
      const title = tune && words.tunes[tune];
      return title ? { ...part, title } : part;
    }),
  };
}

function toPlayStep(content: object): LessonStep {
  const checked = validateActivity(content);

  if (!checked.ok) {
    throw new Error(
      `An instrument's set can't be played: ${checked.issues.map(({ message }) => message).join("; ")}`,
    );
  }

  return { content: checked.content, kind: "activity" };
}

function toExplanation(content: object): LessonStep {
  return { content: parseStepContent("explanation", content), kind: "explanation" };
}

function toBodyStep({
  instrument,
  said: { picture: alt, ...text },
}: {
  instrument: InstrumentId;
  said: NonNullable<LessonWords["body"]>;
}): LessonStep {
  const picture = alt ? findInstrumentPicture(instrument) : null;

  if (!alt || !picture) {
    return toExplanation(text);
  }

  return { ...toExplanation({ ...text, image: { alt, prompt: picture.prompt } }), picture };
}

function toLesson({
  instrument,
  lesson,
  words,
}: {
  instrument: InstrumentId;
  lesson: MethodLesson;
  words: MethodWords;
}): InstrumentLesson {
  const family = findInstrument(instrument)?.family;
  const said = family && words.lessons[family][lesson.key];

  if (!said) {
    throw new Error(`The ${instrument}'s lesson ${lesson.key} has no words`);
  }

  const fields = (parts: readonly MethodPart[]) => toPlayFields({ instrument, parts, words });

  const steps = [
    ...(said.body ? [toBodyStep({ instrument, said: said.body })] : []),
    ...(said.newThing
      ? [
          toExplanation({
            ...said.newThing,
            ...(lesson.shows.length > 0 && {
              explore: { fields: fields(lesson.shows), template: "play" },
            }),
          }),
        ]
      : []),
    toPlayStep({
      check: { explanation: said.result, kind: "explore" },
      fields: fields(lesson.play),
      practice: { bridge: said.bridge, hints: [] },
      prompt: said.prompt,
      template: "play",
    }),
  ];

  const content = { canDo: said.canDo, skill: said.skill, steps, title: said.title };

  return {
    ...content,
    key: lesson.key,
    pictures: listLessonPictures({ instrument, key: lesson.key }),
    setTitle: SECOND_STAGE_STARTS.has(lesson.key) ? words.secondStage : null,
    version: versionOf(content),
  };
}

/** An instrument's whole course in one language, written by code. Null for one without a method. */
export function buildInstrumentCourse({
  instrument,
  language,
}: {
  instrument: InstrumentId;
  language: SupportedLocale;
}): InstrumentCourseContent | null {
  const method = methodOf(instrument);

  if (method.length === 0) {
    return null;
  }

  const words = methodWords(language);

  const chapters = [...Map.groupBy(method, (lesson) => lesson.chapter)].map(([key, lessons]) => ({
    ...words.chapters[lessons.some((lesson) => lesson.key === "first-chord") ? "firstChords" : key],
    key,
    lessons: lessons.map((lesson) => toLesson({ instrument, lesson, words })),
  }));

  const { name } = words.instruments[instrument];
  const content = { chapters, description: words.course, title: name };
  return { ...content, version: versionOf(content) };
}

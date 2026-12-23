import { randomUUID } from "node:crypto";
import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { isAnswerableStep } from "../../../lesson-player/lesson-run";
import { toScreenQuestion } from "../../../library/lessons/_utils/screen-question-item";
import { toMathCheckContent } from "../../../library/steps/_utils/math-check-content";
import { type Screen, type ScreenList, type StoredScreens } from "./schema";
import { type ScreenLesson } from "./snapshot";
import { type resolveVocabulary } from "./vocabulary";

const HAS_BASIS: ReadonlySet<StepKind> = new Set(["check", "typedAnswer"]);
const FIRST_OPTION_ID = "a".codePointAt(0) ?? 0;

/** What a screen's writer may leave out: which option is which, and the sentence a question rests on. */
export function fillAddedContent({
  content,
  kind,
}: {
  content: Screen["content"];
  kind: StepKind;
}): Screen["content"] {
  const { options } = content;

  return {
    ...(HAS_BASIS.has(kind) && Object.keys(content).length > 0 && { basis: null }),
    ...content,
    ...((kind === "check" || kind === "hook") &&
      Array.isArray(options) && {
        options: options.map((option, index) =>
          isJsonObject(option)
            ? { id: String.fromCodePoint(FIRST_OPTION_ID + index), ...option }
            : option,
        ),
      }),
  };
}

type Added = {
  entry: Extract<ScreenList["screens"][number], { kind: string }>;
  screen: Screen;
  lesson: ScreenLesson;
  vocabulary: Awaited<ReturnType<typeof resolveVocabulary>>;
  newItems: StoredScreens["newItems"];
  allocatedScreen?: Screen;
  path: string;
  problems: string[];
};

function prepareNumeric({
  entry,
  screen,
  lesson,
  newItems,
  allocatedScreen,
  path,
  problems,
}: Added) {
  if (entry.numeric) {
    const result = toMathCheckContent({ input: entry.numeric, language: lesson.language });

    if (!result.ok || entry.kind !== "check" || entry.content) {
      problems.push(
        `${path}.numeric: supply a check with a valid numeric question. ${result.ok ? "Its content is derived from numeric." : result.problems.join(" ")}`,
      );
    } else if (screen.skillId) {
      const question = toScreenQuestion(result.item);

      if (question) {
        screen.itemId = allocatedScreen?.itemId ?? randomUUID();
        newItems.push({ id: screen.itemId, question, skillId: screen.skillId });
        screen.content = z.record(z.string(), z.json()).parse(result.content);
      }
    }
  }
}
export function prepareAdded(input: Added) {
  const { entry, screen, lesson, vocabulary, path, problems } = input;

  if (entry.skillId && !lesson.skillIds.includes(entry.skillId)) {
    problems.push(`${path}.skillId: choose a skill linked to this lesson.`);
  }

  if (!screen.skillId && isAnswerableStep(screen)) {
    problems.push(`${path}.skillId: a question trains a skill. Link one to this lesson first.`);
  }

  screen.wordId = vocabulary.wordRefs.get(entry.word ?? "") ?? null;
  screen.sentenceId = vocabulary.sentenceRefs.get(entry.sentence ?? "") ?? null;
  const wordKind = entry.kind === "translation" || entry.kind === "vocabulary";

  const sentenceKind =
    entry.kind === "listening" || entry.kind === "reading" || entry.kind === "reply";

  if (wordKind ? !screen.wordId : entry.word !== undefined) {
    problems.push(
      `${path}.word: vocabulary and translation require a final word ID or key. Omit word for other kinds.`,
    );
  }

  if (
    (sentenceKind || entry.sentence !== undefined) &&
    (!screen.sentenceId || !(sentenceKind || entry.kind === "spokenAnswer"))
  ) {
    problems.push(
      `${path}.sentence: use a final sentence ID or key for reading, listening, reply or a linked spoken answer.`,
    );
  }

  prepareNumeric(input);
}

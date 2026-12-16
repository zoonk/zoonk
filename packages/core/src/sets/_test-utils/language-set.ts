import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { prisma } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { languageLessonDraft } from "../../library/language/_test-utils/language-lesson-draft";
import { buildLanguageLessonSteps } from "../../library/language/_utils/language-lesson-steps";
import { ensureOpenSetFor } from "../ensure-open-set-for";
import { finishedSets, setGoalFixture } from "./set-goal";

const PROVENANCE = { model: "test", promptVersion: "test", runId: "test" };

export function nounLesson([noun, meaning]: readonly [string, string]): LanguageLessonContent {
  const draft = languageLessonDraft();

  const forms = [
    [`the ${noun}`, `o ${meaning}`],
    [`my ${noun}`, `meu ${meaning}`],
    [`two ${noun}s`, `dois ${meaning}s`],
  ] as const;

  return {
    ...draft,
    practice: draft.practice.map((practice) => ({
      ...practice,
      template: `How much [BLANK] the ${noun}?`,
    })),
    sentences: draft.sentences.map((sentence, index) => ({
      ...sentence,
      sentence:
        [`How much is the ${noun}?`, `Is there a ${noun}?`, `I like my ${noun}`][index] ?? "",
      translation:
        [`Quanto é o ${meaning}?`, `Tem um ${meaning}?`, `Gosto do meu ${meaning}`][index] ?? "",
    })),
    words: draft.words.map((word, index) => ({
      ...word,
      translation: forms[index]?.[1] ?? "",
      word: forms[index]?.[0] ?? "",
    })),
  };
}

async function teachLanguage({
  content,
  language = "pt",
  lessonId,
}: {
  content: LanguageLessonContent;
  language?: string;
  lessonId: string;
}) {
  const { id: organizationId } = await organizationFixture();

  const [words, sentences] = await Promise.all([
    Promise.all(
      content.words.map(({ romanization, word }) =>
        wordFixture({ organizationId, romanization, targetLanguage: "en", word }),
      ),
    ),
    Promise.all(
      content.sentences.map(({ romanization, sentence }) =>
        prisma.sentence.create({
          data: { organizationId, romanization, sentence, targetLanguage: "en" },
        }),
      ),
    ),
    prisma.lesson.update({ data: { language, targetLanguage: "en" }, where: { id: lessonId } }),
  ]);

  const steps = buildLanguageLessonSteps({
    content,
    learnerLanguage: language,
    sentenceIds: sentences.map((sentence) => sentence.id),
    targetLanguage: "en",
    wordIds: words.map((word) => word.id),
  });

  await Promise.all([
    prisma.lessonWord.createMany({
      data: content.words.map(({ distractors, note, translation }, position) => ({
        distractors,
        lessonId,
        note,
        position,
        translation,
        wordId: words[position]?.id ?? "",
        ...PROVENANCE,
      })),
    }),
    prisma.lessonSentence.createMany({
      data: content.sentences.map((sentence, position) => ({
        distractors: sentence.distractors,
        explanation: sentence.explanation,
        lessonId,
        position,
        sentenceId: sentences[position]?.id ?? "",
        translation: sentence.translation,
        translationDistractors: sentence.translationDistractors,
        ...PROVENANCE,
      })),
    }),
    prisma.step.createMany({
      data: steps.map((step, index) => ({
        ...step,
        lessonId,
        position: index + 10,
        ...PROVENANCE,
      })),
    }),
  ]);
}

type LessonEnd = "done" | "skipped";

/** A language learner whose open set has every lesson over, studied or skipped, and its practice next. */
export async function languageSetFixture({
  before = 1,
  contents,
  ends,
  language = "pt",
}: {
  before?: number;
  contents: readonly (LanguageLessonContent | null)[];
  ends: readonly LessonEnd[];
  language?: string;
}) {
  const built = await setGoalFixture({
    goal: { kind: "language", language, targetLanguage: "en" },
  });

  const { goal, items, lessons } = built;

  await Promise.all([
    finishedSets({ count: before, goalId: goal.id }),
    ...contents.map((content, index) =>
      content ? teachLanguage({ content, language, lessonId: lessons[index]?.id ?? "" }) : null,
    ),
  ]);

  await ensureOpenSetFor({ goalId: goal.id, userId: goal.userId });

  await Promise.all(
    ends.flatMap((status, index) => {
      const planItemId = items[index]?.id ?? "";

      return [
        prisma.planItem.update({ data: { status }, where: { id: planItemId } }),
        prisma.goalSetStop.updateMany({
          data: { finishedAt: new Date(), status },
          where: { planItemId },
        }),
      ];
    }),
  );

  return built;
}

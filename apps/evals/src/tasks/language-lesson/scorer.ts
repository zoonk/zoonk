import { answerKeyEvidence } from "@/lib/answer-key-evidence";
import { parseSavedLanguageLesson } from "@/lib/saved-language-lesson";
import { type CodeCheckResult, type TaskCodeChecks } from "@/lib/types";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  definitionNamesWord,
  writesNumberInDigits,
} from "@zoonk/ai/tasks/language/language-lesson-rules";
import { readStageRules } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { findLessonTextProblems } from "@zoonk/ai/tasks/language/learner-text";
import { listDroppedChats } from "@zoonk/core/library/language/_utils/language-lesson-activities";
import { CHAT_NAMES } from "@zoonk/core/library/language/_utils/lesson-chats";
import {
  listBareSignProblems,
  listFirstLessonProblems,
  listLearnerNameProblems,
  listNameProblems,
  listRomanizationProblems,
  listStartsOverProblems,
  listUnseenQuestionProblems,
  listUnshownLines,
  listUnusedWordProblems,
} from "@zoonk/core/library/language/_utils/lesson-footing";
import {
  listHardToSayProblems,
  listLongLineProblems,
  listLongMeaningProblems,
  listTheirLongLineProblems,
} from "@zoonk/core/library/language/_utils/lesson-lengths";
import {
  listKanjiProblems,
  listLessonScriptProblems,
} from "@zoonk/core/library/language/_utils/lesson-script";
import { listBrokenSceneProblems } from "@zoonk/core/library/language/_utils/scene-talk";
import {
  listTaughtAgainProblems,
  listWordingProblems,
} from "@zoonk/core/library/language/_utils/wording-problems";
import { cleanWrittenLanguageLesson } from "@zoonk/core/library/language/write-language-lesson-content";
import { isSameLanguage } from "@zoonk/utils/languages";
import { type LanguageLessonExpected, type LanguageLessonInput } from "./test-cases";

function checkDefinitions(lesson: LanguageLessonContent): CodeCheckResult {
  const named = lesson.words.filter((word) =>
    definitionNamesWord({ definition: word.translation, word: word.word }),
  );

  const kept = lesson.words.filter((word) => !named.includes(word));

  return {
    criteria: ["pairAwareness"],
    passed: kept.length,
    problems: named.map((word) => `"${word.word}" is defined as "${word.translation}".`),
    total: lesson.words.length,
  };
}

/** Production sends these to the lesson's fix pass, so they count against practice design. */
function checkNumbers(lesson: LanguageLessonContent): CodeCheckResult {
  const flagged = lesson.sentences.filter(
    (sentence) =>
      writesNumberInDigits(sentence.sentence) || writesNumberInDigits(sentence.translation),
  );

  return {
    criteria: ["practiceDesign"],
    passed: lesson.sentences.length - flagged.length,
    problems: flagged.map(
      (sentence) =>
        `"${sentence.sentence}" writes a number in digits, so the learner picks its tile by sight.`,
    ),
    total: lesson.sentences.length,
  };
}

/** Production sends these to the lesson's fix pass too: Serbian is stored only in Cyrillic. */
function checkScript({
  lesson,
  targetLanguage,
}: {
  lesson: LanguageLessonContent;
  targetLanguage: string;
}): CodeCheckResult {
  const problems = listLessonScriptProblems({ content: lesson, targetLanguage });

  return { criteria: ["accuracy"], passed: problems.length === 0 ? 1 : 0, problems, total: 1 };
}

/**
 * What production blocks a beginner's lesson over: a line of a first lesson with a form nobody
 * showed, one whose words can't each carry their romanization, and at any level a word taught and
 * never used. The rest only goes to production's fix.
 */
function checkFooting({
  input,
  lesson,
}: {
  input: LanguageLessonInput;
  lesson: LanguageLessonContent;
}): CodeCheckResult {
  const params = { content: lesson, inputs: input };

  const blocking = [
    ...listFirstLessonProblems(params),
    ...listLearnerNameProblems(params),
    ...listRomanizationProblems(params),
    ...listUnusedWordProblems(params),
  ];

  // At A2 a line may use the language's basics, so only the reviewer can judge what's left over.
  const unshown =
    input.firstLesson || readStageRules(input).knowsBasics
      ? []
      : listUnshownLines(params).map(
          ({ forms, line }) => `“${line}” asks for “${forms.join("”, “")}”, which nothing showed.`,
        );

  const toReview = [
    ...unshown,
    ...listLongLineProblems(params),
    ...listHardToSayProblems(params),
    ...listLongMeaningProblems(params),
    ...listTheirLongLineProblems(params),
    ...listNameProblems(params),
    ...listUnseenQuestionProblems(params),
    ...listBareSignProblems(params),
    ...listKanjiProblems(params),
    ...listStartsOverProblems(params),
    ...listBrokenSceneProblems(params),
    ...listWordingProblems({ content: lesson, place: input }),
    ...listTaughtAgainProblems({ content: lesson, place: input }),
  ];

  return {
    criteria: ["practiceDesign"],
    passed: blocking.length + toReview.length === 0 ? 1 : 0,
    problems: [...blocking, ...toReview],
    total: 1,
  };
}

const QUOTED = /[“"«„「](?<phrase>[^”"»“」]+)[”"»“」]/gu;

function toSearchable(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("’", "'")
    .replaceAll(/[^\p{L}\p{M}\p{N}']+/gu, " ")
    .trim();
}

/** What the lesson teaches as right: a wrong option or a crossed-out mistake doesn't count. */
function toTaughtText(lesson: Omit<LanguageLessonContent, "description">): string {
  const wrong = new Set(["distractors", "mistake", "translationDistractors"]);
  return JSON.stringify(lesson, (key, value: unknown) => (wrong.has(key) ? undefined : value));
}

/** Learners read the description before the lesson, so a phrase it names is one the lesson has. */
function checkDescription({
  lesson: { description, ...taught },
  outlinePhrases,
}: {
  lesson: LanguageLessonContent;
  outlinePhrases: readonly string[];
}): CodeCheckResult {
  const read = toSearchable(description);
  const lessonText = toSearchable(toTaughtText(taught));
  const quoted = [...description.matchAll(QUOTED)].flatMap(({ groups }) => groups?.phrase ?? []);
  const named = outlinePhrases.filter((phrase) => read.includes(toSearchable(phrase)));

  const untaught = [...quoted, ...named].filter(
    (phrase) => !lessonText.includes(toSearchable(phrase)),
  );

  return {
    criteria: ["accuracy"],
    passed: untaught.length === 0 ? 1 : 0,
    problems: untaught.map(
      (phrase) => `The description names “${phrase}”, which no screen teaches.`,
    ),
    total: 1,
  };
}

/** Comparisons count a failed check against every criterion it lists, so list only failed ones. */
function combineChecks(first: CodeCheckResult, second: CodeCheckResult): CodeCheckResult {
  return {
    criteria: [first, second].flatMap((check) =>
      check.problems.length > 0 ? (check.criteria ?? []) : [],
    ),
    passed: first.passed + second.passed,
    problems: [...first.problems, ...second.problems],
    total: first.total + second.total,
  };
}

export const checkLanguageLessonOutput: TaskCodeChecks<LanguageLessonExpected> = ({
  output,
  testCase,
}) => {
  const input = testCase.userInput as LanguageLessonInput;
  const lesson = parseSavedLanguageLesson(output);

  if (!lesson) {
    const problems = ["The output isn't a lesson."];
    return { blockingProblems: problems, passed: 0, problems, total: 1 };
  }

  const renderProblems = findLessonTextProblems(lesson);

  const cleaned = cleanWrittenLanguageLesson({
    content: lesson,
    inputs: {
      learnerLanguage: input.learnerLanguage,
      targetLanguage: input.targetLanguage,
      writerInput: input,
    },
  });

  if (!cleaned) {
    const problems =
      renderProblems.length > 0
        ? renderProblems
        : ["The lesson could not supply a grammar tip and enough usable language exercises."];

    return { blockingProblems: problems, passed: 0, problems, total: 1 };
  }

  const rendering = {
    criteria: ["accuracy"],
    passed: renderProblems.length === 0 ? 1 : 0,
    problems: renderProblems,
    total: 1,
  };

  const description = checkDescription({
    lesson: cleaned,
    outlinePhrases: testCase.expected?.outlinePhrases ?? [],
  });

  const numbers = combineChecks(
    combineChecks(description, checkNumbers(lesson)),
    combineChecks(
      checkScript({ lesson: cleaned, targetLanguage: input.targetLanguage }),
      checkFooting({ input, lesson: cleaned }),
    ),
  );

  const dropped = listDroppedChats({ content: cleaned, targetLanguage: input.targetLanguage });

  const checks = combineChecks(combineChecks(rendering, numbers), {
    criteria: ["practiceDesign"],
    passed: dropped.length === 0 ? 1 : 0,
    problems: dropped,
    total: 1,
  });

  return {
    ...(isSameLanguage(input) ? combineChecks(checkDefinitions(lesson), checks) : checks),
    ...answerKeyEvidence((label) => ({
      ...cleaned,
      ...Object.fromEntries(
        CHAT_NAMES.map((name) => {
          const chat = cleaned[name];

          return [
            name,
            chat && {
              ...chat,
              turns: chat.turns.map((turn, index) => label(turn, `${name}.turns[${index}]`)),
            },
          ];
        }),
      ),
      moments: cleaned.moments?.map((item, index) => label(item, `moments[${index}]`)),
      passage: cleaned.passage && label(cleaned.passage, "passage"),
      practice: cleaned.practice.map((item, index) => label(item, `practice[${index}]`)),
      rewrites: cleaned.rewrites?.map((item, index) => label(item, `rewrites[${index}]`)),
      sentences: cleaned.sentences.map((sentence, index) => label(sentence, `sentences[${index}]`)),
      words: cleaned.words.map((word, index) => label(word, `words[${index}]`)),
      writing: cleaned.writing && label(cleaned.writing, "writing"),
    })),
  };
};

import { answerKeyEvidence } from "@/lib/answer-key-evidence";
import { type CodeCheckResult, scoreWithCodeChecks } from "@/lib/code-checked-score";
import { generateScore } from "@/lib/score";
import { type TaskCodeChecks, type TaskScorer, getJudgeExpectations } from "@/lib/types";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  definitionNamesWord,
  findEchoedReplyWord,
  writesNumberInDigits,
} from "@zoonk/ai/tasks/language/language-lesson-rules";
import { listLessonScriptProblems } from "@zoonk/core/library/language/_utils/lesson-script";
import { cleanWrittenLanguageLesson } from "@zoonk/core/library/language/write-language-lesson-content";
import { isSameLanguage } from "@zoonk/utils/languages";
import { LANGUAGE_LESSON_SCORE_CATEGORIES } from "./score-categories";
import { type LanguageLessonInput } from "./test-cases";

export function parseLesson(output: string): LanguageLessonContent | null {
  try {
    return JSON.parse(output) as LanguageLessonContent;
  } catch {
    return null;
  }
}

function checkDefinitions(lesson: LanguageLessonContent): CodeCheckResult {
  const named = lesson.words.filter((word) =>
    definitionNamesWord({ definition: word.translation, word: word.word }),
  );

  const kept = lesson.words.filter((word) => !named.includes(word));

  return {
    criteria: ["pairAwareness"],
    judgedOutput: JSON.stringify({ ...lesson, words: kept }),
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
    judgedOutput: JSON.stringify(lesson),
    passed: lesson.sentences.length - flagged.length,
    problems: flagged.map(
      (sentence) =>
        `"${sentence.sentence}" writes a number in digits, so the learner picks its tile by sight.`,
    ),
    total: lesson.sentences.length,
  };
}

/** Production sends this to the lesson's fix pass too, so it counts against practice design. */
function checkDialogue(lesson: LanguageLessonContent): CodeCheckResult {
  const word = lesson.dialogue ? findEchoedReplyWord(lesson.dialogue) : null;

  return {
    criteria: ["practiceDesign"],
    judgedOutput: JSON.stringify(lesson),
    passed: word ? 0 : 1,
    problems: word
      ? [
          `Only the dialogue's best reply repeats "${word}" from the last line, so the learner picks it by sight.`,
        ]
      : [],
    total: 1,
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

  return {
    criteria: ["accuracy"],
    judgedOutput: JSON.stringify(lesson),
    passed: problems.length === 0 ? 1 : 0,
    problems,
    total: 1,
  };
}

/** Comparisons count a failed check against every criterion it lists, so list only failed ones. */
function combineChecks(first: CodeCheckResult, second: CodeCheckResult): CodeCheckResult {
  return {
    criteria: [first, second].flatMap((check) =>
      check.problems.length > 0 ? (check.criteria ?? []) : [],
    ),
    judgedOutput: first.judgedOutput,
    passed: first.passed + second.passed,
    problems: [...first.problems, ...second.problems],
    total: first.total + second.total,
  };
}

export const checkLanguageLessonOutput: TaskCodeChecks = ({ output, testCase }) => {
  const input = testCase.userInput as LanguageLessonInput;
  const lesson = parseLesson(output);

  if (!lesson) {
    const problems = ["The output isn't a lesson."];
    return { blockingProblems: problems, judgedOutput: output, passed: 0, problems, total: 1 };
  }

  const cleaned = cleanWrittenLanguageLesson({
    content: lesson,
    inputs: {
      learnerLanguage: input.learnerLanguage,
      targetLanguage: input.targetLanguage,
      writerInput: input,
    },
  });

  if (!cleaned) {
    const problems = ["The lesson could not supply enough usable language exercises."];

    return { blockingProblems: problems, judgedOutput: output, passed: 0, problems, total: 1 };
  }

  const shared = combineChecks(
    combineChecks(checkNumbers(lesson), checkDialogue(lesson)),
    checkScript({ lesson: cleaned, targetLanguage: input.targetLanguage }),
  );

  const checks = isSameLanguage(input)
    ? combineChecks(checkDefinitions(lesson), shared)
    : { ...shared, judgedOutput: output };

  return {
    ...checks,
    ...answerKeyEvidence((label) => ({
      ...cleaned,
      practice: cleaned.practice.map((item, index) => label(item, `practice[${index}]`)),
      sentences: cleaned.sentences.map((sentence, index) => label(sentence, `sentences[${index}]`)),
      words: cleaned.words.map((word, index) => label(word, `words[${index}]`)),
      writing: label(cleaned.writing, "writing"),
    })),
  };
};

export const scoreLanguageLesson: TaskScorer = ({ output, testCase }) => {
  const input = testCase.userInput as LanguageLessonInput;

  if (isSameLanguage(input)) {
    return scoreWithCodeChecks({
      check: (value) => checkLanguageLessonOutput({ output: value, testCase }),
      output,
      scoreCategories: LANGUAGE_LESSON_SCORE_CATEGORIES,
      testCase,
    });
  }

  return generateScore({
    expectations: getJudgeExpectations(testCase),
    output,
    prompt: JSON.stringify(testCase.userInput, null, 2),
    scoreCategories: LANGUAGE_LESSON_SCORE_CATEGORIES,
  });
};

import { answerKeyEvidence } from "@/lib/answer-key-evidence";
import { type CodeCheckResult, scoreWithCodeChecks } from "@/lib/code-checked-score";
import { parseSavedLanguageLesson } from "@/lib/saved-language-lesson";
import { type TaskCodeChecks, type TaskScorer } from "@/lib/types";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import {
  definitionNamesWord,
  writesNumberInDigits,
} from "@zoonk/ai/tasks/language/language-lesson-rules";
import { findLessonTextProblems } from "@zoonk/ai/tasks/language/learner-text";
import { listDroppedLanguageActivities } from "@zoonk/core/library/language/_utils/language-lesson-activities";
import { listLessonScriptProblems } from "@zoonk/core/library/language/_utils/lesson-script";
import { cleanWrittenLanguageLesson } from "@zoonk/core/library/language/write-language-lesson-content";
import { isSameLanguage } from "@zoonk/utils/languages";
import { type LanguageLessonInput } from "./test-cases";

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
  const lesson = parseSavedLanguageLesson(output);

  if (!lesson) {
    const problems = ["The output isn't a lesson."];
    return { blockingProblems: problems, judgedOutput: output, passed: 0, problems, total: 1 };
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

    return { blockingProblems: problems, judgedOutput: output, passed: 0, problems, total: 1 };
  }

  const rendering = {
    criteria: ["accuracy"],
    judgedOutput: output,
    passed: renderProblems.length === 0 ? 1 : 0,
    problems: renderProblems,
    total: 1,
  };

  const numbers = combineChecks(
    checkNumbers(lesson),
    checkScript({ lesson: cleaned, targetLanguage: input.targetLanguage }),
  );

  const dropped = listDroppedLanguageActivities({
    content: cleaned,
    targetLanguage: input.targetLanguage,
  });

  const checks = combineChecks(combineChecks(rendering, numbers), {
    criteria: ["practiceDesign"],
    judgedOutput: output,
    passed: dropped.length === 0 ? 1 : 0,
    problems: dropped,
    total: 1,
  });

  return {
    ...(isSameLanguage(input) ? combineChecks(checkDefinitions(lesson), checks) : checks),
    ...answerKeyEvidence((label) => ({
      ...cleaned,
      conversation: cleaned.conversation && {
        ...cleaned.conversation,
        turns: cleaned.conversation.turns.map((turn, index) =>
          label(turn, `conversation.turns[${index}]`),
        ),
      },
      practice: cleaned.practice.map((item, index) => label(item, `practice[${index}]`)),
      sentences: cleaned.sentences.map((sentence, index) => label(sentence, `sentences[${index}]`)),
      words: cleaned.words.map((word, index) => label(word, `words[${index}]`)),
      writing: label(cleaned.writing, "writing"),
    })),
  };
};

export const scoreLanguageLesson: TaskScorer = ({ criteria, output, testCase }) =>
  scoreWithCodeChecks({
    check: (value) => checkLanguageLessonOutput({ output: value, testCase }),
    criteria,
    output,
    testCase,
  });

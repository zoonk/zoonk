import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { findClipUrls } from "../../audio/shared-speech-clips";
import { loadStartChapters } from "../../language/aims/course-start";
import { AIM_BANDS } from "../../language/aims/language-bands";
import { findBankRow, readBank } from "../../language/level-test/_utils/level-test-bank";
import { getLevelTestPlanning } from "../../language/level-test/_utils/level-test-planning";
import {
  showLevelTestOptions,
  toBankAnswer,
} from "../../language/level-test/_utils/level-test-shown-order";
import { getLevelTestStart } from "../../language/level-test/_utils/level-test-start-score";
import {
  gradeLevelTestAnswer,
  isValidLevelTestAnswer,
} from "../../language/level-test/level-test-answer";
import {
  type LevelTestAnswerInput,
  type LevelTestBank,
  type LevelTestProgress,
  levelTestProgressSchema,
} from "../../language/level-test/level-test-contract";
import {
  getLevelTestConfirmation,
  getNextLevelTestStep,
} from "../../language/level-test/level-test-rules";
import { type LanguagePath, loadLanguagePath } from "../../library/courses/load-language-path";

/** Whoever takes this check said they know some, which the app's own test hears as holding a simple conversation. */
const SAID = "conversational";

export async function loadSchoolCheck({ courseId }: { courseId: string }) {
  const path = await loadLanguagePath(courseId);

  if (!path) {
    return null;
  }

  const { language, targetLanguage } = path;

  const [row, chapters] = await Promise.all([
    findBankRow({ language, targetLanguage }),
    loadStartChapters({ courseId }),
  ]);

  const bank = readBank(row);

  if (!bank) {
    return null;
  }

  const texts = [...bank.questions, ...(bank.confirmations ?? [])].flatMap((question) =>
    question.skill === "listening" ? [question.passage] : [],
  );

  const clips = await findClipUrls({ language: targetLanguage, texts });

  const canPlay = (
    question:
      | LevelTestBank["questions"][number]
      | NonNullable<LevelTestBank["confirmations"]>[number],
  ) => question.skill !== "listening" || clips.has(question.passage);

  return {
    bank: {
      ...bank,
      confirmations: bank.confirmations?.filter(canPlay),
      questions: bank.questions.filter(canPlay),
    },
    clips,
    pastBasicsId: chapters.find(({ passed }) => !passed)?.chapterId ?? null,
    path,
  };
}

export function readCheck(check: unknown, id: string): LevelTestProgress {
  const saved = levelTestProgressSchema.parse(check ?? {});
  return { ...getLevelTestStart(SAID), ...saved, attemptId: id, sortsOptions: true };
}

type Check = { bank: LevelTestBank; path: LanguagePath; progress: LevelTestProgress };

function options({ path, progress }: Check) {
  return {
    attemptId: progress.attemptId,
    goalId: path.courseId,
    language: path.targetLanguage,
    sortsOptions: true,
  };
}

export function takeCheckAnswer(check: Check, input: LevelTestAnswerInput) {
  const { bank, progress } = check;
  const step = getNextLevelTestStep({ bank, progress, start: progress.start });

  if (step.kind === "done" || step.question.id !== input.questionId) {
    return progress;
  }

  const { question } = step;

  if (!isValidLevelTestAnswer({ input, question }) || input.audioDeferred || input.skipped) {
    return progress;
  }

  const selected = toBankAnswer({ ...options(check), input, question });
  const correct = gradeLevelTestAnswer({ input: selected, question });

  return {
    ...progress,
    answers: [
      ...progress.answers,
      {
        answerIndex: selected.answerIndex,
        answerIndices: selected.answerIndices,
        correct,
        durationMs: 0,
        id: question.id,
      },
    ],
  };
}

export function showCheck(
  check: Check & {
    clips: Map<string, string>;
    /** The chapter somebody past the first set phrases starts on. Null while the course has too few to say. */
    pastBasicsId: string | null;
  },
) {
  const { bank, clips, pastBasicsId, path, progress } = check;
  const input = { bank, progress, start: progress.start };
  const step = getNextLevelTestStep(input);

  if (step.kind !== "done") {
    const { question } = step;
    const listening = question.skill === "listening";

    return {
      kind: "ask" as const,
      question: {
        audio: listening ? (clips.get(question.passage) ?? null) : null,
        id: question.id,
        multiple: step.kind === "confirmation",
        options: showLevelTestOptions({ ...options(check), question }),
        passage: listening ? null : question.passage,
        prompt: question.question,
      },
    };
  }

  const { through } = getLevelTestConfirmation(input);

  const { planningStart } = getLevelTestPlanning({
    input,
    level: SAID,
    skipped: through ?? undefined,
  });

  const level = CEFR_LEVELS[planningStart ?? 0] ?? "A1";

  if (level === "A1") {
    return { chapterId: null, kind: "done" as const, level };
  }

  const band = level === "A2" ? null : AIM_BANDS[level];
  const first = path.lessons.find((lesson) => lesson.level === band);
  return { chapterId: first?.chapterId ?? pastBasicsId, kind: "done" as const, level };
}

import "server-only";
import { createHash } from "node:crypto";
import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { checkLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson-check";
import { generateLanguageLessonTip } from "@zoonk/ai/tasks/language/language-lesson-tip";
import { isSameLanguage } from "@zoonk/utils/languages";
import { done, skipped } from "../lessons/_utils/lesson-activity-stages";
import { readStagedLessonVersion } from "../lessons/lesson-versions";
import { readSavedStepMarks } from "../marks/step-marks";
import { toReviewProblems } from "../quality/lesson-review-problems";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { type GrammarTip } from "../steps/contract/teaching-steps";
import { cleanLanguageTip } from "./_utils/clean-language-lesson";
import { grammarTipText, toStoredGrammarTip } from "./_utils/grammar-tip";
import { readLanguageLessonInputs } from "./_utils/language-lesson-inputs";
import { languageTipScriptProblem } from "./_utils/lesson-script";
import {
  type StoredLanguageLesson,
  findPublishedLanguageLesson,
  toPublishedLanguageReviewScreens,
} from "./_utils/published-language-lesson";
import { ALPHABET_IDENTITY_PREFIX } from "./alphabet/alphabet-identity";

type Analytics = Parameters<typeof generateLanguageLessonTip>[0]["analytics"];
type TipContent = { text: string; tip: GrammarTip; title: string };
type Source = { costUsd: number; key: string; kind: "tip"; lessonId: string };

export type LanguageTipDraftState = Source &
  ({ stage: "tipWrite" } | { stage: "tipCheck"; content: TipContent; writerModel: string });

const SERVICE_TIER = chooseServiceTier({ wait: "later" });

const REASON =
  "Breaks the grammar tip into steps with examples so learners can read and use the rule as they practice.";

function findSkipReason(lesson: StoredLanguageLesson | null): string | null {
  if (!lesson || lesson.ownerId || lesson.visibility === "private") {
    return "Not a Library lesson.";
  }

  if (!lesson.targetLanguage) {
    return "Not a language lesson.";
  }

  if (lesson.identityKey.startsWith(ALPHABET_IDENTITY_PREFIX)) {
    return "An alphabet lesson.";
  }

  if (lesson.contentStatus !== "completed" || lesson.steps.length === 0) {
    return "Not written yet.";
  }

  return null;
}

async function readTipLesson(lessonId: string) {
  const lesson = await findPublishedLanguageLesson(lessonId);
  const skip = findSkipReason(lesson);

  if (!lesson || skip) {
    return { skip: skip ?? "Not a Library lesson." };
  }

  const screen = lesson.steps.find(({ kind }) => kind === "explanation");
  const parsed = screen && safeParseStepContent("explanation", screen.content);

  if (!screen || !parsed?.success) {
    return { skip: "Has no readable explanation screen." };
  }

  if (parsed.data.tip) {
    return { skip: "Already has a tip written as steps." };
  }

  const [inputs, staged] = await Promise.all([
    readLanguageLessonInputs(lessonId),
    readStagedLessonVersion(lessonId),
  ]);

  if (staged || !inputs) {
    return { skip: staged ? "A new version is waiting to replace it." : "Not a language lesson." };
  }

  const key = createHash("sha256")
    .update(JSON.stringify([inputs.writerInput, lesson]))
    .digest("hex");

  return { inputs, key: `tip:${key}`, lesson, previous: parsed.data, screen };
}

export async function prepareLanguageTipDraft(lessonId: string) {
  const { key, skip } = await readTipLesson(lessonId);
  return key === undefined ? { skip } : { key, path: "tip" as const };
}

function readPractice(steps: StoredLanguageLesson["steps"]) {
  return steps.flatMap(({ content, kind }) => {
    const parsed = kind === "fillBlank" && safeParseStepContent("fillBlank", content);

    return parsed && parsed.success
      ? parsed.data.answers.map((answer) => ({ answer, template: parsed.data.template }))
      : [];
  });
}

function changed(state: LanguageTipDraftState) {
  return done({
    ...state,
    key: null,
    outcome: skipped(state.lessonId, "It changed while it was drafted. Draft it again."),
  });
}

export async function writeLanguageTipDraft({
  analytics,
  state,
}: {
  analytics?: Analytics;
  state: Extract<LanguageTipDraftState, { stage: "tipWrite" }>;
}) {
  const read = await readTipLesson(state.lessonId);

  if (read.key !== state.key) {
    return changed(state);
  }

  const { inputs, lesson, previous } = read;

  const written = await generateLanguageLessonTip({
    ...inputs.writerInput,
    analytics,
    lesson: {
      practice: readPractice(lesson.steps),
      sentences: lesson.sentences.map(({ sentence, translation }) => ({
        sentence: sentence.sentence,
        translation,
      })),
      tip: { text: previous.text, title: previous.title ?? "" },
      words: lesson.words.map(({ translation, word }) => ({ translation, word: word.word })),
    },
    serviceTier: SERVICE_TIER,
  });

  const costUsd = state.costUsd + (written.provenance.costUsd ?? 0);

  const cleaned = cleanLanguageTip({
    sameLanguage: isSameLanguage(inputs),
    targetLanguage: inputs.targetLanguage,
    tip: written.data.tip,
  });

  const problem = languageTipScriptProblem({ targetLanguage: inputs.targetLanguage, tip: cleaned });

  if (problem || !cleaned.title || cleaned.steps.length === 0) {
    return done({
      ...state,
      costUsd,
      outcome: skipped(state.lessonId, problem ?? "The writer returned an empty title or tip."),
    });
  }

  const tip = toStoredGrammarTip({ language: inputs.targetLanguage, tip: cleaned });
  const content = { text: grammarTipText(tip), tip, title: cleaned.title };
  const parsed = safeParseStepContent("explanation", content);

  if (!parsed.success) {
    return done({
      ...state,
      costUsd,
      outcome: skipped(state.lessonId, "The writer returned an invalid explanation."),
    });
  }

  return {
    ...state,
    content,
    costUsd,
    stage: "tipCheck" as const,
    writerModel: written.provenance.model,
  };
}

export async function checkLanguageTipDraft({
  analytics,
  state,
}: {
  analytics?: Analytics;
  state: Extract<LanguageTipDraftState, { stage: "tipCheck" }>;
}) {
  const read = await readTipLesson(state.lessonId);

  if (read.key !== state.key) {
    return changed(state);
  }

  const { inputs, lesson, screen } = read;
  const { content, lessonId } = state;

  const { data, provenance } = await checkLanguageLesson({
    ...inputs.writerInput,
    analytics,
    screens: toPublishedLanguageReviewScreens({
      lesson,
      screens: lesson.steps.map((step) => (step.id === screen.id ? { ...step, content } : step)),
    }),
    serviceTier: SERVICE_TIER,
    writerModel: state.writerModel,
  });

  const costUsd = state.costUsd + (provenance.costUsd ?? 0);

  const findings = toReviewProblems(data.issues).map(({ problem, screen: number }) => ({
    problem,
    stepId: number === null ? null : (lesson.steps[number]?.id ?? null),
  }));

  if (findings.some(({ stepId }) => stepId === screen.id)) {
    return done({
      ...state,
      costUsd,
      outcome: { findings, lessonId, reason: "The check flagged the new tip.", status: "skipped" },
    });
  }

  const replacement = {
    ...(screen.sourceId && { citation: { page: screen.sourcePage, sourceId: screen.sourceId } }),
    content,
    idea: readSavedStepMarks(screen.marks)?.ideaIndex ?? null,
    kind: "explanation" as const,
    ...(screen.mediaAssetId && { mediaAssetId: screen.mediaAssetId }),
    ...(screen.skillId && { skillId: screen.skillId }),
  };

  return done({
    ...state,
    costUsd,
    outcome: {
      added: [],
      dropped: [],
      findings,
      lessonId,
      reason: REASON,
      setScreens: {
        screens: lesson.steps.map(({ id }) => (id === screen.id ? replacement : { id })),
        version: screen.version,
      },
      status: "drafted",
    },
  });
}

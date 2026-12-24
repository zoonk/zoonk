import { createHash } from "node:crypto";
import "server-only";
import { generateLanguageLessonActivities } from "@zoonk/ai/tasks/language/language-lesson";
import { checkLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson-check";
import { toJson } from "@zoonk/db";
import { type ActivityFinding } from "../lessons/_utils/review-activities";
import {
  type FinishedLessonActivitiesDraft,
  type LessonActivitiesDraft,
} from "../lessons/add-lesson-activities";
import { toReviewProblems } from "../quality/lesson-review-problems";
import { safeParseStepContent } from "../steps/contract/step-contract";
import { cleanLanguageActivities } from "./_utils/clean-language-lesson";
import { buildLanguageActivities } from "./_utils/language-lesson-activities";
import { readLanguageLessonInputs } from "./_utils/language-lesson-inputs";
import {
  describeLanguageDraft,
  placeLanguageDraft,
  readActivityTemplate,
} from "./_utils/place-language-activities";
import {
  type StoredLanguageLesson,
  findLanguageLessonSkip,
  findPublishedLanguageLesson,
  taughtSentences,
  toPublishedLanguageReviewScreens,
} from "./_utils/published-language-lesson";

type Analytics = Parameters<typeof generateLanguageLessonActivities>[0]["analytics"];

type StoredStep = StoredLanguageLesson["steps"][number];

const NOTHING_FITS = "Neither a conversation nor a table fits.";

/** A screen the check flagged or that failed validation may pass in another draft; "nothing fits" stands. */
export function draftsLanguageAgain(draft: LessonActivitiesDraft): boolean {
  return draft.status === "skipped" && draft.reason !== NOTHING_FITS;
}

function findSkipReason(lesson: StoredLanguageLesson | null): string | null {
  const skip = findLanguageLessonSkip(lesson);

  if (skip || !lesson) {
    return skip;
  }

  if (lesson.steps.some((step) => step.kind === "activity" && !readActivityTemplate(step))) {
    return "Already has an activity screen.";
  }

  return null;
}

function readTip(steps: readonly StoredStep[]) {
  const tip = steps.find((step) => step.kind === "explanation");
  const parsed = tip ? safeParseStepContent("explanation", tip.content) : null;

  return parsed?.success ? { text: parsed.data.text, title: parsed.data.title ?? "" } : null;
}

/** A word or sentence fix changes the lesson's rows, not its screens, and the draft reads both. */
function draftKey({ base, lesson }: { base: string; lesson: StoredLanguageLesson }): string {
  return createHash("sha256")
    .update(JSON.stringify(["conversation", base, lesson.words, taughtSentences(lesson)]))
    .digest("hex");
}

export type LanguageDraftState = { costUsd: number; key: string; lessonId: string } & (
  | { stage: "languageWrite" }
  | {
      stage: "languageCheck";
      written: Awaited<ReturnType<typeof generateLanguageLessonActivities>>["data"];
      writerModel: string;
    }
);

/** The key a draft of the lesson is saved under: its screens' fingerprint and its rows. */
export async function readLanguageDraftKey({
  base,
  lessonId,
}: {
  base: string;
  lessonId: string;
}): Promise<string | null> {
  const lesson = await findPublishedLanguageLesson(lessonId);
  return lesson ? draftKey({ base, lesson }) : null;
}

/** Whether the lesson can get the screens, and the key its draft is saved under. */
export async function prepareLanguageDraft({
  base,
  lessonId,
}: {
  base: string;
  lessonId: string;
}): Promise<{ key: string; path: "language" } | { skip: string }> {
  const read = await readLesson(lessonId);

  if (read.skip !== undefined) {
    return { skip: read.skip };
  }

  return { key: draftKey({ base, lesson: read.lesson }), path: "language" };
}

async function readLesson(lessonId: string) {
  const lesson = await findPublishedLanguageLesson(lessonId);
  const skip = findSkipReason(lesson);
  const tip = lesson ? readTip(lesson.steps) : null;
  const inputs = lesson && !skip ? await readLanguageLessonInputs(lessonId) : null;

  if (!lesson || skip || !tip || !inputs) {
    return { skip: skip ?? "Has no tip screen." };
  }

  // Every screen of a language lesson trains its first skill, and an added question must train one.
  const { skillId } = inputs;

  if (!skillId) {
    return { skip: "Has no linked skill." };
  }

  return { inputs, lesson, skillId, tip };
}

async function readDraftable(lessonId: string) {
  const read = await readLesson(lessonId);

  if (read.skip !== undefined) {
    throw new Error(`Lesson ${lessonId} can no longer be drafted: ${read.skip}`);
  }

  return read;
}

/**
 * Writes the pattern table and conversation for a published language lesson: the ones it lacks, and a
 * new conversation for one it has. One model call.
 */
export async function writeLanguageDraft({
  analytics,
  state,
}: {
  analytics?: Analytics;
  state: Extract<LanguageDraftState, { stage: "languageWrite" }>;
}): Promise<LanguageDraftState> {
  const { inputs, lesson, tip } = await readDraftable(state.lessonId);

  const written = await generateLanguageLessonActivities({
    ...inputs.writerInput,
    analytics,
    hasPatternTable: lesson.steps.some((step) => readActivityTemplate(step) === "patternTable"),
    lesson: {
      sentences: taughtSentences(lesson).map(({ sentence, translation }) => ({
        sentence: sentence.sentence,
        translation,
      })),
      tip,
      words: lesson.words.map(({ translation, word }) => ({ translation, word: word.word })),
    },
  });

  return {
    ...state,
    costUsd: state.costUsd + (written.provenance.costUsd ?? 0),
    stage: "languageCheck",
    writerModel: written.provenance.model,
    written: written.data,
  };
}

function prepareScreens(
  lesson: StoredLanguageLesson,
  targetLanguage: string,
  written: Extract<LanguageDraftState, { stage: "languageCheck" }>["written"],
) {
  const taught = taughtSentences(lesson);

  const built = buildLanguageActivities({
    content: {
      ...cleanLanguageActivities(written, targetLanguage),
      sentences: taught.map(({ sentence, ...row }) => ({
        ...row,
        ...sentence,
        speakingPrompt: null,
      })),
    },
    targetLanguage,
  });

  const dropped = Object.entries(built).flatMap(([template, { issues }]) =>
    issues.length > 0 ? [`The ${template} was left out: ${issues.join("; ")}`] : [],
  );

  const activities = {
    ...(built.conversation.content ? { conversation: built.conversation.content } : {}),
    ...(built.patternTable.content ? { patternTable: built.patternTable.content } : {}),
  };

  const byText = new Map(taught.map((row) => [row.sentence.sentence, row.sentenceId]));
  const sentenceRef = (text: string) => byText.get(text) ?? text;

  const newSentences = (activities.conversation ?? []).flatMap(({ sentence }) =>
    byText.has(sentence.sentence)
      ? []
      : [
          {
            distractors: sentence.distractors,
            explanation: sentence.explanation,
            sentence: { romanization: sentence.romanization, sentence: sentence.sentence },
            sentenceId: sentence.sentence,
            translation: sentence.translation,
            translationDistractors: sentence.translationDistractors,
          },
        ],
  );

  return { activities, dropped, newSentences, sentenceRef, taught };
}

/**
 * Places the written screens where new lessons have them, a new conversation in place of the one the
 * lesson has, checks them with the language lesson check, and returns the `setScreens` fix that
 * makes the ones it doesn't flag. A flagged turn drops the whole conversation. The check also reads
 * the published lesson when neither activity fits.
 */
export async function checkLanguageDraft({
  analytics,
  state,
}: {
  analytics?: Analytics;
  state: Extract<LanguageDraftState, { stage: "languageCheck" }>;
}): Promise<FinishedLessonActivitiesDraft> {
  const { inputs, lesson, skillId } = await readDraftable(state.lessonId);
  const { costUsd, key, lessonId } = state;

  const finish = (outcome: LessonActivitiesDraft, cost: number): FinishedLessonActivitiesDraft => ({
    costUsd: cost,
    key,
    lessonId,
    outcome,
    stage: "done",
  });

  const { activities, dropped, newSentences, sentenceRef, taught } = prepareScreens(
    lesson,
    inputs.targetLanguage,
    state.written,
  );

  const { placed } = placeLanguageDraft({ activities, steps: lesson.steps });

  const { data, provenance } = await checkLanguageLesson({
    ...inputs.writerInput,
    analytics,
    screens: toPublishedLanguageReviewScreens({
      lesson: { ...lesson, sentences: [...lesson.sentences, ...newSentences] },
      screens: placed.map((entry) => {
        if ("step" in entry) {
          return entry.step;
        }

        const sentenceId =
          entry.template === "conversation" ? sentenceRef(entry.sentence.sentence) : null;

        return {
          content: toJson(entry.content),
          kind: sentenceId ? "reply" : "activity",
          sentenceId,
          wordId: null,
        };
      }),
    }),
    writerModel: placed.some((entry) => "template" in entry)
      ? state.writerModel
      : (lesson.steps[0]?.model ?? ""),
  });

  const checkedCost = costUsd + (provenance.costUsd ?? 0);

  const located = toReviewProblems(data.issues).map(({ problem, screen }) => ({
    entry: screen === null ? undefined : placed[screen],
    problem,
  }));

  const flagged = located.flatMap(({ entry, problem }) =>
    entry && "template" in entry ? [{ problem, template: entry.template }] : [],
  );

  const findings: ActivityFinding[] = located.flatMap(({ entry, problem }) =>
    entry && "template" in entry ? [] : [{ problem, stepId: entry?.step.id ?? null }],
  );

  const flaggedTemplates = new Set(flagged.map(({ template }) => template));

  const conversation = flaggedTemplates.has("conversation") ? undefined : activities.conversation;

  const { placed: kept, replacesConversation } = placeLanguageDraft({
    activities: {
      conversation,
      patternTable: flaggedTemplates.has("patternTable") ? undefined : activities.patternTable,
    },
    steps: lesson.steps,
  });

  const added = kept.flatMap((entry, index) =>
    "template" in entry ? [{ screen: index + 1, template: entry.template }] : [],
  );

  const checkDropped = flagged.map(
    ({ problem, template }) => `The check flagged the ${template}: ${problem}`,
  );

  if (added.length === 0 && !replacesConversation) {
    const reason = [...dropped, ...checkDropped].join(" ");

    return finish(
      { findings, lessonId, reason: reason || NOTHING_FITS, status: "skipped" },
      checkedCost,
    );
  }

  return finish(
    {
      added,
      dropped: [...dropped, ...checkDropped],
      findings,
      lessonId,
      reason: describeLanguageDraft({
        added: added.map(({ template }) => template),
        replaced: replacesConversation,
      }),
      setScreens: {
        screens: kept.map((entry) => {
          if ("step" in entry) {
            return { id: entry.step.id };
          }

          const screen = { content: entry.content, idea: null, skillId };

          return entry.template === "conversation"
            ? { ...screen, kind: "reply", sentence: sentenceRef(entry.sentence.sentence) }
            : { ...screen, kind: "activity" };
        }),
        sentences: [
          ...(conversation ? taught : lesson.sentences).map(({ sentenceId }) => ({
            id: sentenceId,
          })),
          ...(conversation ? newSentences : []).map(({ sentence, sentenceId, ...row }) => ({
            ...row,
            ...sentence,
            key: sentenceId,
            otherSentenceOrders: [],
            otherTranslationOrders: [],
          })),
        ],
        version: lesson.steps[0]?.version ?? 1,
      },
      status: "drafted",
    },
    checkedCost,
  );
}

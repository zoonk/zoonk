import "server-only";
import { createHash } from "node:crypto";
import { generateLanguageLessonActivities } from "@zoonk/ai/tasks/language/language-lesson";
import { checkLanguageLesson } from "@zoonk/ai/tasks/language/language-lesson-check";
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
  findPublishedLanguageLesson,
  toPublishedLanguageReviewScreens,
} from "./_utils/published-language-lesson";
import { ALPHABET_IDENTITY_PREFIX } from "./alphabet/alphabet-identity";

type Analytics = Parameters<typeof generateLanguageLessonActivities>[0]["analytics"];

type StoredStep = StoredLanguageLesson["steps"][number];

function findSkipReason(lesson: StoredLanguageLesson | null): string | null {
  if (!lesson?.targetLanguage) {
    return "Not a language lesson.";
  }

  if (lesson.identityKey.startsWith(ALPHABET_IDENTITY_PREFIX)) {
    return "An alphabet lesson.";
  }

  if (lesson.contentStatus !== "completed" || lesson.steps.length === 0) {
    return "Not written yet.";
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
    .update(JSON.stringify([base, lesson.words, lesson.sentences]))
    .digest("hex");
}

export type LanguageDraftState = { costUsd: number; key: string; lessonId: string } & (
  | { stage: "languageWrite" }
  | ({ stage: "languageCheck" } & (
      | {
          written: Awaited<ReturnType<typeof generateLanguageLessonActivities>>["data"];
          writerModel: string;
        }
      | { written: null; skipReason: string }
    ))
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
 * Writes the pattern table and dialogue for a published language lesson: the ones it lacks, and a
 * new dialogue for one it has. One model call.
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
    lesson: {
      sentences: lesson.sentences.map(({ sentence, translation }) => ({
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

/**
 * Places the written screens where new lessons have them, a new dialogue in place of the one the
 * lesson has, checks them with the language lesson check, and returns the `setScreens` fix that
 * makes the ones it doesn't flag. A flagged dialogue keeps the lesson's own. The check also reads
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

  const built = state.written
    ? buildLanguageActivities({
        content: cleanLanguageActivities(state.written),
        targetLanguage: inputs.targetLanguage,
      })
    : null;

  const dropped = Object.entries(built ?? {}).flatMap(([template, { issues }]) =>
    issues.length > 0 ? [`The ${template} was left out: ${issues.join("; ")}`] : [],
  );

  const activities = {
    ...(built?.dialogue.content ? { dialogue: built.dialogue.content } : {}),
    ...(built?.patternTable.content ? { patternTable: built.patternTable.content } : {}),
  };

  const { keep, placed, replacesDialogue } = placeLanguageDraft({
    activities,
    steps: lesson.steps,
  });

  const { data, provenance } = await checkLanguageLesson({
    ...inputs.writerInput,
    analytics,
    screens: toPublishedLanguageReviewScreens({
      lesson,
      screens: placed.map((entry) =>
        "step" in entry
          ? entry.step
          : { content: entry.content, kind: "activity", sentenceId: null, wordId: null },
      ),
    }),
    writerModel:
      state.written && (activities.dialogue || activities.patternTable)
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

  const kept = keep(flaggedTemplates);

  const added = kept.flatMap((entry, index) =>
    "template" in entry ? [{ screen: index + 1, template: entry.template }] : [],
  );

  const checkDropped = flagged.map(
    ({ problem, template }) => `The check flagged the ${template}: ${problem}`,
  );

  if (added.length === 0) {
    const reason =
      "skipReason" in state ? state.skipReason : [...dropped, ...checkDropped].join(" ");

    return finish(
      {
        findings,
        lessonId,
        reason: reason || "Neither a dialogue nor a table fits.",
        status: "skipped",
      },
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
        replaced: replacesDialogue && added.some(({ template }) => template === "dialogue"),
      }),
      setScreens: {
        screens: kept.map((entry) =>
          "step" in entry
            ? { id: entry.step.id }
            : { content: entry.content, idea: null, kind: "activity", skillId },
        ),
        version: lesson.steps[0]?.version ?? 1,
      },
      status: "drafted",
    },
    checkedCost,
  );
}

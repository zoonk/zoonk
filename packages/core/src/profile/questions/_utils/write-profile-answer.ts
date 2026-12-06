import { type MemoryOrigin, type TransactionClient } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import {
  changesAudienceAnswers,
  releaseGoalAudienceWaits,
} from "../../../goals/_utils/release-goal-audience-waits";
import {
  PROFILE_QUESTION_VERSIONS,
  type ProfileAnswerInput,
  isBiographyQuestion,
} from "../profile-question-contract";
import { oweProfileTools } from "./owe-profile-tools";
import { type ProfileQuestionState, getQuestionFacts } from "./profile-question-state";
import { replaceProfileFacts } from "./save-profile-facts";

async function saveSettings({
  tx,
  userId,
  input,
}: {
  tx: TransactionClient;
  userId: string;
  input: ProfileAnswerInput;
}) {
  if (input.question === "conditions") {
    await tx.learnerCondition.deleteMany({ where: { userId } });

    if (!input.answer.declined && input.answer.conditions.length > 0) {
      await tx.learnerCondition.createMany({
        data: input.answer.conditions.map((condition) => ({ ...condition, userId })),
      });
    }
  }

  if (input.question === "learningSupport") {
    const data = {
      learningNeeds: input.answer.declined ? [] : input.answer.needs,
      soundsEnabled: input.answer.soundEffects,
    };

    await tx.userLearningProfile.upsert({
      create: { userId, ...data },
      update: data,
      where: { userId },
    });
  }

  if (input.question === "addressForm") {
    const data = { addressForm: input.answer.declined ? null : input.answer.form };

    await tx.userLearningProfile.upsert({
      create: { userId, ...data },
      update: data,
      where: { userId },
    });
  }
}

/** Saves one answer and the work it owes; returns whether a fact went to the sensitivity check. */
export async function writeProfileAnswer({
  input,
  locale,
  memoryEnabled,
  origin,
  state,
  tx,
  userId,
  viewer,
}: {
  input: ProfileAnswerInput;
  locale: SupportedLocale;
  memoryEnabled: boolean;
  origin?: MemoryOrigin;
  state: ProfileQuestionState;
  tx: TransactionClient;
  userId: string;
  viewer: EntitlementViewer | null;
}): Promise<boolean> {
  const checked =
    isBiographyQuestion(input.question) || (input.question === "learningSupport" && memoryEnabled)
      ? await replaceProfileFacts({
          existing: getQuestionFacts({ facts: state.facts, question: input.question }),
          input,
          locale,
          origin,
          tx,
          userId,
          viewer,
        })
      : false;

  await saveSettings({ input, tx, userId });

  const data = {
    answeredAt: new Date(),
    outcome: input.answer.declined ? ("declined" as const) : ("answered" as const),
    version: PROFILE_QUESTION_VERSIONS[input.question],
  };

  await tx.profileAnswer.upsert({
    create: { question: input.question, userId, ...data },
    update: data,
    where: { userId_question: { question: input.question, userId } },
  });

  if (changesAudienceAnswers([input.question])) {
    await releaseGoalAudienceWaits({ tx, userId });
  }

  await oweProfileTools({ changedQuestions: [input.question], locale, memoryEnabled, tx, userId });

  return checked;
}

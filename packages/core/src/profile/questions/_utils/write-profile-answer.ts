import { type MemoryOrigin, type TransactionClient } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import {
  changesAudienceAnswers,
  releaseGoalAudienceWaits,
} from "../../../goals/_utils/release-goal-audience-waits";
import { changeSaying, writeSaying } from "../../sayings/_utils/saying-writes";
import { type ProfileAnswerInput } from "../profile-question-contract";
import { PROFILE_QUESTION_VERSIONS, isBiographyQuestion } from "../profile-question-rules";
import { oweProfileTools } from "./owe-profile-tools";
import { type ProfileQuestionState, getQuestionFacts } from "./profile-question-state";
import { replaceProfileFacts } from "./save-profile-facts";

const SUPPORT_SAYING = { source: "onboarding", sourceRef: "learningSupport" } as const;

/** Answering again, such as after going back in onboarding, replaces the saying it saved before. */
async function saveSupportSaying(
  tx: TransactionClient,
  { text, userId }: { text: string; userId: string },
) {
  const saved = await tx.learnerSaying.findFirst({
    select: { id: true },
    where: { ...SUPPORT_SAYING, removedAt: null, userId },
  });

  await (saved
    ? changeSaying(tx, { id: saved.id, text, userId })
    : writeSaying(tx, { ...SUPPORT_SAYING, goalId: null, text, userId }));
}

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

  if (input.question === "learningSupport" && input.answer.text) {
    await saveSupportSaying(tx, { text: input.answer.text, userId });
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
  const checked = isBiographyQuestion(input.question)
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

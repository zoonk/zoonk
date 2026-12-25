import { type Filter, type MemoryOrigin, type TransactionClient, eq, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import {
  changesAudienceAnswers,
  oweAudienceJudgments,
} from "../../../goals/_utils/owe-audience-judgments";
import { changeSaying, writeSaying } from "../../sayings/_utils/saying-writes";
import { type ProfileAnswerInput } from "../profile-question-contract";
import { PROFILE_QUESTION_VERSIONS, isBiographyQuestion } from "../profile-question-rules";
import { oweProfileTools } from "./owe-profile-tools";
import { type ProfileQuestionState, getQuestionFacts } from "./profile-question-state";
import { replaceProfileFacts } from "./save-profile-facts";

const SUPPORT_SAYING = {
  source: "onboarding",
  sourceRef: "learningSupport",
} satisfies Filter<"learnerSayings">;

async function saveSupportSaying(
  tx: TransactionClient,
  { text, userId }: { text: string | null; userId: string },
) {
  const saved = await tx.query.learnerSayings.findFirst({
    columns: { id: true },
    where: { ...SUPPORT_SAYING, removedAt: { isNull: true }, userId },
  });

  if (saved) {
    await changeSaying(tx, { id: saved.id, text, userId });
  } else if (text) {
    await writeSaying(tx, { ...SUPPORT_SAYING, goalId: null, text, userId });
  }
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
    await tx.delete(tables.learnerConditions).where(eq(tables.learnerConditions.userId, userId));

    if (!input.answer.declined && input.answer.conditions.length > 0) {
      const rows = input.answer.conditions.map((condition) => ({ ...condition, userId }));

      if (rows.length > 0) {
        await tx.insert(tables.learnerConditions).values(rows);
      }
    }
  }

  if (input.question === "learningSupport") {
    await saveSupportSaying(tx, { text: input.answer.text || null, userId });
  }

  if (input.question === "addressForm") {
    const data = { addressForm: input.answer.declined ? null : input.answer.form };

    await tx
      .insert(tables.userLearningProfiles)
      .values({ userId, ...data })
      .onConflictDoUpdate({ set: data, target: tables.userLearningProfiles.userId });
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
    origin: origin ?? "said",
    outcome: input.answer.declined ? ("declined" as const) : ("answered" as const),
    version: PROFILE_QUESTION_VERSIONS[input.question],
  };

  await tx
    .insert(tables.profileAnswers)
    .values({ question: input.question, userId, ...data })
    .onConflictDoUpdate({
      set: data,
      target: [tables.profileAnswers.userId, tables.profileAnswers.question],
    });

  if (changesAudienceAnswers([input.question])) {
    await oweAudienceJudgments({ tx, userId });
  }

  await oweProfileTools({ changedQuestions: [input.question], locale, memoryEnabled, tx, userId });

  return checked;
}

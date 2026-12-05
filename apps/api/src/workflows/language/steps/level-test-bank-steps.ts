import { progressStep } from "@/workflows/_shared/stream-status";
import { type CallWait } from "@zoonk/ai/provider-options";
import { type LevelTestBankPart } from "@zoonk/ai/tasks/language/level-test-bank-parts";
import { type TestLevel } from "@zoonk/ai/tasks/language/level-test-levels";
import {
  checkLevelTestBankQuestions,
  claimLevelTestBankCheck,
  keepCheckedLevelTestQuestions,
} from "@zoonk/core/language/level-test/check-level-test-bank";
import { type LevelTestQuestion } from "@zoonk/core/language/level-test/level-test-contract";
import {
  type OwedLevelTestAudio,
  findOwedLevelTestAudio,
  listLevelTestPassagesToVoice,
  settleLevelTestAudio,
  voiceLevelTestPassage,
} from "@zoonk/core/language/level-test/prepare-level-test-audio";
import {
  type LevelTestBankClaim,
  type LevelTestBankLevel,
  claimLevelTestBank,
  releaseLevelTestBankClaim,
  storeLevelTestBank,
  writeLevelTestBankPart,
} from "@zoonk/core/language/level-test/write-level-test-bank";
import { type LevelTestBankStepName } from "@zoonk/core/library/generation/generation-steps";
import { type WORKFLOW_ERROR_STEP } from "@zoonk/core/workflows/steps";
import { type ContentAnalytics } from "../../_shared/content-analytics";

export type LevelTestBankStreamStep = LevelTestBankStepName | typeof WORKFLOW_ERROR_STEP;

export type LanguagePair = { language: string; targetLanguage: string };

type BankAnalytics = { analytics?: ContentAnalytics; workflowRunId: string };

export const levelTestBankProgressStep = progressStep<LevelTestBankStreamStep>;

function toBankAnalytics({ analytics, workflowRunId }: BankAnalytics) {
  return { distinctId: analytics?.distinctId, goalId: analytics?.goalId, traceId: workflowRunId };
}

export async function claimLevelTestBankStep(
  pair: LanguagePair,
  upgrade?: true,
): Promise<LevelTestBankClaim> {
  "use step";

  return upgrade ? claimLevelTestBank(pair, true) : claimLevelTestBank(pair);
}

export async function writeLevelTestBankPartStep({
  level,
  pair,
  part,
  wait = "soon",
  ...analytics
}: BankAnalytics & {
  level: TestLevel;
  pair: LanguagePair;
  part: LevelTestBankPart;
  wait?: CallWait;
}) {
  "use step";

  return writeLevelTestBankPart({ analytics: toBankAnalytics(analytics), level, pair, part, wait });
}

export async function checkLevelTestBankQuestionsStep<
  Question extends Pick<
    LevelTestQuestion,
    "answerIndex" | "level" | "options" | "passage" | "question"
  >,
>({
  pair,
  questions,
  wait,
  ...analytics
}: BankAnalytics & { pair: LanguagePair; questions: Question[]; wait: CallWait }): Promise<
  Question[]
> {
  "use step";

  return checkLevelTestBankQuestions({
    analytics: toBankAnalytics(analytics),
    pair,
    questions,
    wait,
  });
}

export async function storeLevelTestBankStep(input: {
  claimId: string;
  levels: LevelTestBankLevel[];
  pair: LanguagePair;
}): Promise<"lost" | "written"> {
  "use step";

  return storeLevelTestBank(input);
}

export async function releaseLevelTestBankClaimStep(input: {
  claimId: string;
  pair: LanguagePair;
}): Promise<void> {
  "use step";

  await releaseLevelTestBankClaim(input);
}

export async function claimLevelTestBankCheckStep(
  pair: LanguagePair,
): Promise<LevelTestQuestion[] | null> {
  "use step";

  return claimLevelTestBankCheck(pair);
}

export async function keepCheckedLevelTestQuestionsStep(input: {
  keptIds: string[];
  pair: LanguagePair;
}): Promise<{ removed: number }> {
  "use step";

  return keepCheckedLevelTestQuestions(input);
}

export async function findOwedLevelTestAudioStep(
  pair: LanguagePair,
): Promise<OwedLevelTestAudio | null> {
  "use step";

  return findOwedLevelTestAudio(pair);
}

export async function settleLevelTestAudioStep(input: {
  owed: OwedLevelTestAudio;
  pair: LanguagePair;
}): Promise<void> {
  "use step";

  await settleLevelTestAudio(input);
}

export async function listLevelTestPassagesStep(pair: LanguagePair): Promise<string[]> {
  "use step";

  return listLevelTestPassagesToVoice(pair);
}

/** One clip per step, so a failed clip retries alone and never fails the test. */
export async function voiceLevelTestPassageStep({
  analytics,
  language,
  text,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  language: string;
  text: string;
  workflowRunId: string;
}): Promise<void> {
  "use step";

  await voiceLevelTestPassage({
    analytics: toBankAnalytics({ analytics, workflowRunId }),
    language,
    text,
  });
}

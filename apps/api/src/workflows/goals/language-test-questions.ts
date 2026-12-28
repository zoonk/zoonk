import { saveLanguageQuestions, writeTestScenario } from "@zoonk/core/skill-tests/language-bank";
import { type LanguageBatch } from "@zoonk/core/skill-tests/question-bank";
import { settle } from "../_shared/workflow-report";
import { voiceSharedClip } from "../audio/voice-shared-clip";
import {
  checkLevelTestBankQuestionsStep,
  writeLevelTestBankPartStep,
} from "../language/steps/level-test-bank-steps";

async function saveLanguageStep(input: Parameters<typeof saveLanguageQuestions>[0]) {
  "use step";
  return saveLanguageQuestions(input);
}

async function scenarioStep(input: Parameters<typeof writeTestScenario>[0]) {
  "use step";
  return writeTestScenario(input);
}

const PART = 4;

async function writeCheckedPart({
  batch,
  offset,
  userId,
  workflowRunId,
}: {
  batch: LanguageBatch;
  offset: number;
  userId: string;
  workflowRunId: string;
}) {
  const pair = { language: batch.language, targetLanguage: batch.targetLanguage };
  const context = { analytics: { distinctId: userId }, pair, workflowRunId };

  const part = { count: PART, independent: true, offset, skill: batch.mode };

  const { questions, provenance } = await writeLevelTestBankPartStep({
    ...context,
    level: batch.level,
    part,
  });

  const checked =
    questions.length > 0
      ? await checkLevelTestBankQuestionsStep({ ...context, questions, wait: "soon" })
      : [];

  return { provenance, questions: checked };
}

export async function fillLanguageBatch(input: {
  batch: LanguageBatch;
  scope: string;
  userId: string;
  workflowRunId: string;
}) {
  const { batch, scope, userId, workflowRunId } = input;

  const parts = Array.from({ length: Math.ceil(batch.count / PART) + 1 }, (_, index) =>
    writeCheckedPart({ ...input, offset: index * PART }),
  );

  const written = await settle("writeLanguageQuestions", parts);

  const selected = written
    .flatMap((part) => (part.status === "fulfilled" ? [part.value] : []))
    .flatMap(({ questions, provenance }) => questions.map((question) => ({ provenance, question })))
    .slice(0, batch.count);

  const tasks = selected.map(async ({ question, provenance }) => {
    if (batch.mode === "reading") {
      return { provenance, question };
    }

    const { passage } = question;

    const [scenario] = await Promise.all([
      scenarioStep({ batch, passage, userId, workflowRunId }),
      voiceSharedClip({
        analytics: { distinctId: userId },
        language: batch.targetLanguage,
        text: passage,
      }),
    ]);

    return { provenance, question, scenario };
  });

  const results = await settle("prepareLanguageQuestion", tasks);

  const entries = results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );

  return saveLanguageStep({ batch, entries, scope });
}

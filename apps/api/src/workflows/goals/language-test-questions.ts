import { saveLanguageQuestions, writeTestScenario } from "@zoonk/core/skill-tests/language-bank";
import { type LanguageBatch } from "@zoonk/core/skill-tests/question-bank";
import { voiceSharedClip } from "../audio/voice-shared-clip";
import {
  checkLevelTestBankQuestionsStep,
  writeLevelTestBankPartStep,
} from "../language/steps/level-test-bank-steps";

async function saveStep(input: Parameters<typeof saveLanguageQuestions>[0]) {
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

  const written = await Promise.all(parts);

  const selected = written
    .flatMap(({ questions, provenance }) => questions.map((question) => ({ provenance, question })))
    .slice(0, batch.count);

  const tasks = selected.map(async ({ question, provenance }) => {
    const part = { provenance, questions: [question] };

    if (batch.mode === "reading") {
      return saveStep({ batch, part, scope });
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

    return saveStep({ batch, part, scenario, scope });
  });

  const counts = await Promise.all(tasks);
  return counts.reduce((sum, count) => sum + count, 0);
}

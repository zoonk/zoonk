import { type MockQuestionWrites } from "@zoonk/core/exams/mocks/prepare-mock-questions";
import { type ItemSources } from "@zoonk/core/library/items/item-sources";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { settle } from "../_shared/workflow-report";
import { preparePartSet } from "../listening/steps/listening-sets-steps";
import { voiceListeningRecording } from "../listening/voice-listening-recording";
import { readItemSources } from "./read-item-sources";
import { prepareSkillExamFormatItems } from "./steps/exam-format-items-step";
import { loadMockWritingSkillsStep } from "./steps/mock-question-steps";

type WriteContext = {
  analytics?: ContentAnalytics;
  goalId: string;
  later: boolean;
  workflowRunId: string;
};

function getAnswerFormat(
  write: MockQuestionWrites["writes"][number],
  defaultFormat: MockQuestionWrites["quickFormat"],
) {
  const { writer } = write.format;

  if (writer.kind === "shortAnswer") {
    return { entry: null, format: "typed", options: null, select: null } as const;
  }

  if (writer.kind === "item") {
    return writer.answerFormat;
  }

  if ((writer.choice?.kind ?? defaultFormat) === "trueFalse") {
    return { entry: null, format: "trueFalse", options: null, select: null } as const;
  }

  return {
    entry: null,
    format: "multipleChoice",
    options: writer.choice?.options ?? null,
    select: 1,
  } as const;
}

const QUESTIONS_PER_BATCH = 10;

/* oxlint-disable no-await-in-loop -- Each skill batch compares against the preceding batch saved to the bank. */
async function writeSkillBatches({
  analytics,
  goalId,
  later,
  quickFormat,
  skillId,
  workflowRunId,
  writes,
}: MockQuestionWrites & WriteContext & { skillId: string }) {
  let written = 0;
  let sources: ItemSources | undefined;

  const targets = writes.flatMap((write) => {
    const answerFormat = getAnswerFormat(write, quickFormat);
    return write.skillIds.includes(skillId) ? [{ answerFormat, write }] : [];
  });

  for (const { answerFormat, write } of targets) {
    for (let remaining = write.questionsPerSkill; remaining > 0; remaining -= QUESTIONS_PER_BATCH) {
      const [skill] = await loadMockWritingSkillsStep({ goalId, skillIds: [skillId] });

      if (!skill) {
        return written;
      }

      // A mock asks a law's own text, so even one a learner waits for reads it first.
      sources ??= await readItemSources({
        analytics,
        skills: [skill],
        wait: "later",
        workflowRunId,
      });

      written += await prepareSkillExamFormatItems({
        analytics,
        count: Math.min(remaining, QUESTIONS_PER_BATCH),
        mock: skill,
        pick: { answerFormat, skill, style: write.format.style },
        sources,
        wait: later ? "later" : "learner",
        workflowRunId,
      });
    }
  }

  return written;
}

/* oxlint-enable no-await-in-loop */

/** Whether any question was written. */
export async function writeMockQuestions(
  input: MockQuestionWrites & WriteContext,
): Promise<boolean> {
  const skills = new Set(input.writes.flatMap((write) => write.skillIds));

  const results = await settle(
    "mockSkillQuestions",
    [...skills].map((skillId) => writeSkillBatches({ ...input, skillId })),
  );

  return results.some((result) => result.status === "fulfilled" && result.value > 0);
}

export async function prepareMockRecordings({
  goalId,
  recordings,
  later,
  workflowRunId,
}: {
  goalId: string;
  recordings: NonNullable<MockQuestionWrites["recordings"]>;
  later: boolean;
  workflowRunId: string;
}) {
  const wait = later ? "later" : "learner";

  const prepare = async (part: (typeof recordings.parts)[number]) => {
    const setId = await preparePartSet({
      exam: recordings.exam,
      mockGoalId: goalId,
      part,
      wait,
      workflowRunId,
    });

    if (setId) {
      await voiceListeningRecording({ setId, wait, workflowRunId });
    }
  };

  for (const part of recordings.parts) {
    // oxlint-disable-next-line no-await-in-loop -- The next part can reuse an unvoiced set until this part voices it.
    await settle("mockRecordings", [prepare(part)]);
  }
}

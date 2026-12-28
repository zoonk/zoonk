import { chooseServiceTier } from "@zoonk/ai/provider-options";
import { type QuestionWritingClaim } from "@zoonk/core/entitlements/question-writing";
import {
  fillTestOut,
  readTestOutListening,
  settleTestOutWriting,
  writeTestOutListeningSet,
} from "@zoonk/core/learner/test-out/write-test-out-questions";
import { toContentAnalytics } from "@zoonk/core/library/generation/content-analytics";
import {
  TEST_OUT_QUESTIONS_READY_STEP,
  type TestOutQuestionsStepName,
} from "@zoonk/core/library/generation/generation-steps";
import { EVERYONE } from "@zoonk/core/library/private-to";
import { getWorkflowMetadata } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { storeKeyCheckedItemSet } from "../_shared/item-set-steps";
import { acquireRunToken } from "../_shared/run-token";
import { settleHoldStep } from "../brands/steps/hold-steps";
import { voiceListeningRecording } from "../listening/voice-listening-recording";
import { preparePlacementItems } from "./placement-items";
import { type QuestionWritingResult, runQuestionWriting } from "./question-writing-run";

export type TestOutQuestionsInput = {
  analytics?: ContentAnalytics;
  claim?: QuestionWritingClaim;
  goalId: string;
  /** A level's test-out also needs a recording with its questions. */
  listening: boolean;
  skillIds: string[];
  testOutId: string;
};

const TEST_OUT_FORMATS = ["multipleChoice", "tap"] as const;
const wait = "soon";

type Listening = NonNullable<Awaited<ReturnType<typeof readTestOutListening>>>;

export function getTestOutQuestionsToken({ testOutId }: Pick<TestOutQuestionsInput, "testOutId">) {
  return `test-out-questions:${testOutId}`;
}

async function settleWritingStep(input: Parameters<typeof settleTestOutWriting>[0]) {
  "use step";
  await settleTestOutWriting(input);
}

async function readListeningStep(testOutId: string) {
  "use step";

  return readTestOutListening(testOutId);
}

async function writeListeningStep({
  analytics,
  language,
  level,
  scriptLanguage,
  topic,
}: Pick<Listening, "language" | "level" | "scriptLanguage"> & {
  analytics: ReturnType<typeof toContentAnalytics>;
  topic: NonNullable<Listening["topic"]>;
}) {
  "use step";

  return writeTestOutListeningSet({
    analytics,
    language,
    level,
    scriptLanguage,
    serviceTier: chooseServiceTier({ wait }),
    topic,
  });
}

/** One recording for the level's first shared topic; a run already writing it for another learner is left to finish. */
async function writeListening({
  analytics,
  onStored,
  testOutId,
  workflowRunId,
}: {
  analytics: ContentAnalytics;
  onStored: () => void;
  testOutId: string;
  workflowRunId: string;
}) {
  const needed = await readListeningStep(testOutId);
  const key = needed?.unvoicedSetId ?? needed?.topic?.id;

  if (!key) {
    return;
  }

  using claim = await acquireRunToken(`level-test-out-listening:${key}`);
  const current = await readListeningStep(testOutId);

  if (claim.conflict || !current) {
    return;
  }

  const { language, level, scriptLanguage, topic } = current;
  const content = toContentAnalytics({ analytics, scope: EVERYONE, workflowRunId });

  const setId =
    current.unvoicedSetId ??
    (topic?.id === key
      ? await storeKeyCheckedItemSet({
          analytics: content,
          set: await writeListeningStep({
            analytics: content,
            language,
            level,
            scriptLanguage,
            topic,
          }),
          wait,
        })
      : null);

  if (setId) {
    onStored();
    await voiceListeningRecording({ analytics, setId, wait, workflowRunId });
  }
}

/** What was written stays, so the learner's Try again writes only what the test still needs. */
async function fillTestOutStep(...input: Parameters<typeof fillTestOut>) {
  "use step";

  return fillTestOut(...input);
}

export async function testOutQuestionsWorkflow(
  input: TestOutQuestionsInput,
): Promise<QuestionWritingResult> {
  "use workflow";

  const { goalId, listening, skillIds, testOutId } = input;
  const { workflowRunId } = getWorkflowMetadata();
  const analytics = input.analytics ?? { distinctId: goalId, goalId };
  const recording = { stored: false };

  try {
    return await runQuestionWriting<TestOutQuestionsStepName>({
      steps: { ready: TEST_OUT_QUESTIONS_READY_STEP, write: "writeTestOutQuestions" },
      write: async () => {
        // oxlint-disable-next-line zoonk/no-silent-catch -- The first failure is rethrown below, once both have ended.
        const results = await Promise.allSettled([
          preparePlacementItems({
            analytics: input.analytics,
            exceptAnswered: true,
            formats: TEST_OUT_FORMATS,
            goalId,
            skillIds,
            workflowRunId,
          }),
          listening
            ? writeListening({
                analytics,
                onStored: () => {
                  recording.stored = true;
                },
                testOutId,
                workflowRunId,
              })
            : null,
        ]);

        const failed = results.find((result) => result.status === "rejected");

        if (!failed && (await fillTestOutStep(testOutId, input.analytics?.platform ?? null))) {
          return "written";
        }

        const [items] = results;

        if (input.claim) {
          await settleWritingStep({
            claim: input.claim,
            testOutId,
            written: recording.stored || (items.status === "fulfilled" && items.value.written > 0),
          });
        }

        if (failed) {
          throw failed.reason;
        }

        return "failed";
      },
    });
  } finally {
    if (analytics.holdId) {
      await settleHoldStep(analytics.holdId);
    }
  }
}

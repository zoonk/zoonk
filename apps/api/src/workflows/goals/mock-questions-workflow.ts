import { type MockQuestionWrites } from "@zoonk/core/exams/mocks/prepare-mock-questions";
import { safeAsync } from "@zoonk/utils/error";
import { getWorkflowMetadata } from "workflow";
import { startOnce, waitForRunToken } from "../_shared/run-token";
import { reportFromWorkflow, settle, settleEach } from "../_shared/workflow-report";
import { endFollowUpStep } from "../follow-ups/steps/follow-up-steps";
import { ensureGoalExamWordsStep } from "../research/steps/exam-words-steps";
import { writeMockWritingPrompts } from "../sessions/writing-prompt-workflow";
import { openMockPaperProgress } from "./mock-paper-progress";
import { prepareMockRecordings, writeMockQuestions } from "./mock-question-writes";
import { pickMockSetTargetsStep, prepareItemSet } from "./steps/item-set-step";
import {
  checkMockSupplyStep,
  listExamSupplyGoalsStep,
  listMockPrepWritesStep,
} from "./steps/mock-question-steps";

type SupplyRequest = {
  goalId: string;
  examBlueprintId: string | null;
  later: boolean;
  paper?: string;
};

type SupplyAsk = { id: string; revision: number };

function supplyKey(input: SupplyRequest) {
  return `mock-supply:${input.examBlueprintId ?? input.goalId}`;
}

export function startMockSupply(input: SupplyRequest, ask?: SupplyAsk) {
  const request = ask ? `${ask.id}:${ask.revision}` : "ahead";

  return startOnce(mockSupplyWorkflow, [{ ...input, ask }], `${supplyKey(input)}:${request}`);
}

type PaperProgress = Awaited<ReturnType<typeof openMockPaperProgress>>;
type SupplyPlan = { goalId: string; priority?: string };

async function preparePaperSets({
  progress,
  supply,
  goalId,
  workflowRunId,
}: {
  progress: PaperProgress;
  supply: MockQuestionWrites;
  goalId: string;
  workflowRunId: string;
}) {
  if (!supply.allowStimulusSets) {
    return false;
  }

  try {
    const sets = await pickMockSetTargetsStep({
      goalId,
      quickFormat: supply.quickFormat,
      writes: supply.writes,
    });

    if (sets.length === 0) {
      return false;
    }

    await progress.start("writeMockTexts");

    const stored = await settle(
      "mockItemSets",
      sets.map((target) =>
        prepareItemSet({ goalId, target, wait: supply.later ? "later" : "learner", workflowRunId }),
      ),
    );

    return stored.some((result) => result.status === "fulfilled" && result.value);
  } catch (error) {
    await reportFromWorkflow("Preparing a mock paper failed", { error });
    return false;
  }
}

async function writePaperQuestions({
  goalId,
  progress,
  supply,
  workflowRunId,
}: {
  goalId: string;
  progress: PaperProgress;
  supply: MockQuestionWrites;
  workflowRunId: string;
}) {
  if (supply.writes.length > 0 || supply.writing.length > 0) {
    await progress.start("writeMockQuestions");
  }

  const { mockQuestions } = await settleEach({
    mockQuestions: writeMockQuestions({ ...supply, goalId, workflowRunId }),
    mockWriting: writeMockWritingPrompts(supply.writing),
  });

  const { recordings } = supply;

  if (recordings) {
    await progress.start("recordMockListening");
    await prepareMockRecordings({ goalId, later: supply.later, recordings, workflowRunId });
  }

  return mockQuestions;
}

function countQuestions({ writes }: MockQuestionWrites) {
  return writes.reduce((sum, write) => sum + write.questionsPerSkill * write.skillIds.length, 0);
}

async function writePaper({
  input,
  progress,
  supply,
  workflowRunId,
}: {
  input: SupplyPlan;
  progress: PaperProgress;
  supply: MockQuestionWrites;
  workflowRunId: string;
}) {
  const questions = await safeAsync(() =>
    writePaperQuestions({ goalId: input.goalId, progress, supply, workflowRunId }),
  );

  if (questions.error) {
    await reportFromWorkflow("Preparing a mock paper failed", { error: questions.error });
  }

  const { data, error } = await safeAsync(() =>
    listMockPrepWritesStep({ ...input, only: supply.key }),
  );

  if (error) {
    await reportFromWorkflow("Preparing a mock paper failed", { error });
  }

  const [left] = data?.papers ?? [];
  const asked = countQuestions(supply);

  // A writer that never shortens the paper would be paid again on every daily pass.
  if (questions.data?.written && left && asked > 0 && countQuestions(left) >= asked) {
    await reportFromWorkflow("A mock paper is as short after its questions were written", {
      details: { paper: supply.key },
    });
  }

  await progress.end(data?.papers.length === 0 ? "written" : "short");
}

async function preparePaper({
  input,
  progress,
  supply,
  workflowRunId,
}: {
  input: SupplyPlan;
  progress: PaperProgress;
  supply: MockQuestionWrites;
  workflowRunId: string;
}) {
  const addedSets = await preparePaperSets({
    goalId: input.goalId,
    progress,
    supply,
    workflowRunId,
  });

  const plan = addedSets ? await listMockPrepWritesStep({ ...input, only: supply.key }) : null;
  const remaining = plan ? plan.papers[0] : supply;

  if (remaining) {
    await writePaper({ input, progress, supply: remaining, workflowRunId });
  } else {
    await progress.end("written");
  }
}

async function preparePapers({
  input,
  workflowRunId,
}: {
  input: SupplyPlan;
  workflowRunId: string;
}) {
  const { goalId, priority } = input;

  if (priority) {
    const progress = await openMockPaperProgress({ goalId, paper: priority });

    try {
      const { papers } = await listMockPrepWritesStep(input);
      const supply = papers.find(({ key }) => key === priority);

      if (supply) {
        await preparePaper({ input, progress, supply, workflowRunId });
      } else {
        await progress.end("written");
      }
    } finally {
      await progress.end("short");
    }

    return;
  }

  const { papers } = await listMockPrepWritesStep(input);

  const ordered = papers.toSorted(
    (a, b) => Number(Boolean(a.alternative)) - Number(Boolean(b.alternative)),
  );

  /* oxlint-disable no-await-in-loop -- The next paper can use what the previous one just wrote. */
  for (const [index, paper] of ordered.entries()) {
    const fresh = index === 0 ? null : await listMockPrepWritesStep({ ...input, only: paper.key });
    const supply = fresh ? fresh.papers[0] : paper;

    if (supply) {
      const progress = await openMockPaperProgress({ goalId, paper: supply.key });

      try {
        await preparePaper({ input, progress, supply, workflowRunId });
      } finally {
        await progress.end("short");
      }
    }
  }
  /* oxlint-enable no-await-in-loop */
}

async function prepareGoalSupply({
  ask,
  goalId,
  paper,
  workflowRunId,
}: {
  ask?: SupplyAsk;
  goalId: string;
  paper?: string;
  workflowRunId: string;
}) {
  try {
    await ensureGoalExamWordsStep(goalId);
    await preparePapers({ input: { goalId, priority: paper }, workflowRunId });
  } finally {
    await checkMockSupplyStep(goalId, { priority: paper });

    // A writer that can't fill the shortage would spend again on every later pass, so a run that
    // reached its recount answers the ask; the recount's alert and the daily supply take it from here.
    if (ask) {
      await endFollowUpStep(ask);
    }
  }
}

/** Started through `startMockSupply`; tests run it directly. @internal */
export async function mockSupplyWorkflow(input: SupplyRequest & { ask?: SupplyAsk }) {
  "use workflow";
  const { workflowRunId } = getWorkflowMetadata();

  if (!(await waitForRunToken(supplyKey(input)))) {
    throw new Error("The previous mock supply run is still writing.");
  }

  const goals = input.ask ? [input.goalId] : await listExamSupplyGoalsStep(input);

  for (const goalId of goals) {
    // oxlint-disable-next-line no-await-in-loop -- Recount after each goal so peers draw on the questions just written.
    await prepareGoalSupply({
      ask: input.ask,
      goalId,
      paper: !input.later && goalId === input.goalId ? input.paper : undefined,
      workflowRunId,
    });
  }
}

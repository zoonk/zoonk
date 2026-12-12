import { type MockQuestionWrites } from "@zoonk/core/exams/mocks/prepare-mock-questions";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHook, getWritable } from "workflow";
import { mockHookConflict } from "../../../mocks/workflow";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { writeMockWritingPrompts } from "../sessions/writing-prompt-workflow";
import { writeMockQuestions } from "./mock-question-writes";
import { mockSupplyWorkflow } from "./mock-questions-workflow";
import { pickMockSetTargetsStep, prepareItemSet } from "./steps/item-set-step";
import {
  checkMockSupplyStep,
  listExamSupplyGoalsStep,
  listMockPrepWritesStep,
} from "./steps/mock-question-steps";

vi.mock("@sentry/nextjs", () => ({ flush: vi.fn() }));

vi.mock("../research/steps/exam-words-steps", () => ({ ensureGoalExamWordsStep: vi.fn() }));

vi.mock("./mock-question-writes", () => ({
  prepareMockRecordings: vi.fn(),
  writeMockQuestions: vi.fn(),
}));

// Stand in for the child prompt workflows and their provider while exercising the paper's stream.
vi.mock("../sessions/writing-prompt-workflow", () => ({ writeMockWritingPrompts: vi.fn() }));

vi.mock(import("./steps/mock-question-steps"), async (importOriginal) => ({
  ...(await importOriginal()),
  checkMockSupplyStep: vi.fn(),
  listExamSupplyGoalsStep: vi.fn(),
  listMockPrepWritesStep: vi.fn(),
}));

// Choosing a paper's shared texts reads the exam's bank; core's tests cover it.
vi.mock("./steps/item-set-step", () => ({
  pickMockSetTargetsStep: vi.fn().mockResolvedValue([]),
  prepareItemSet: vi.fn(),
}));

function paper(
  key: string,
  { alternative, later = true, ...rest }: Partial<MockQuestionWrites> = {},
) {
  return {
    alternative,
    key,
    later,
    quickFormat: "multipleChoice",
    writes: [QUESTIONS],
    writing: [],
    ...rest,
  } satisfies MockQuestionWrites;
}

const QUESTIONS = {
  format: {
    key: "choice",
    sections: [],
    share: 1,
    style: null,
    writer: { choice: null, kind: "quick" },
  },
  questionsPerSkill: 2,
  skillIds: ["skill"],
} satisfies MockQuestionWrites["writes"][number];

const GOAL_ID = "goal";
const DAY_1 = JSON.stringify(["full", 1, null]);
const DAY_2 = JSON.stringify(["full", 2, null]);
const SCHEDULED = "2026-11-21T00:00:00.000Z";

function waitedRequest() {
  const ask = { id: crypto.randomUUID(), revision: 0 };
  return { ask, examBlueprintId: null, goalId: GOAL_ID, later: false, paper: DAY_1 };
}

/** Each planning read in turn: the first plan, a recount after texts if any, then whether it's written. */
function plan(...reads: MockQuestionWrites[][]) {
  const planned = vi.mocked(listMockPrepWritesStep).mockReset();

  for (const papers of reads) {
    planned.mockResolvedValueOnce({ papers, urgentShort: false });
  }

  planned.mockResolvedValue({ papers: [], urgentShort: false });
}

function streamedSteps(key: string) {
  const calls = vi.mocked(getWritable).mock.calls;
  const namespace = `mock-paper:${GOAL_ID}:${key}`;

  return getStreamedEvents()
    .filter((_, index) => calls[index]?.[0]?.namespace === namespace)
    .map((event) => `${String(event.step)}:${String(event.status)}`);
}

describe(mockSupplyWorkflow, () => {
  beforeEach(() => {
    vi.mocked(pickMockSetTargetsStep).mockReset().mockResolvedValue([]);
  });

  it.each([true, false])("prioritizes the waiting paper when waiting is %s", async (waiting) => {
    const waitedOn = paper("waited on", { later: !waiting });
    const scheduled = paper("scheduled", { alternative: true });
    const full = paper("full", { alternative: true });
    const half = paper("half", { alternative: true });
    const otherDay = paper("other day", { alternative: true });
    const written: string[] = [];

    vi.mocked(writeMockQuestions)
      .mockClear()
      .mockImplementation(async ({ key }) => {
        written.push(key);
        return { failed: 0, written: 1 };
      });

    vi.mocked(listMockPrepWritesStep).mockImplementation(async ({ only }) => ({
      papers: only
        ? [scheduled, full, half, otherDay].filter(
            ({ key }) =>
              key === only &&
              !written.includes(key) &&
              !(key === half.key && written.includes(full.key)),
          )
        : [scheduled, waitedOn, full, half, otherDay],
      urgentShort: false,
    }));

    await mockSupplyWorkflow({
      ask: { id: crypto.randomUUID(), revision: 0 },
      examBlueprintId: null,
      goalId: "goal",
      later: !waiting,
      paper: waiting ? waitedOn.key : undefined,
    });

    expect(written).toStrictEqual(
      waiting ? [waitedOn.key] : [waitedOn.key, scheduled.key, full.key, otherDay.key],
    );

    expect(vi.mocked(writeMockQuestions).mock.calls.map(([{ later }]) => later)).toStrictEqual(
      waiting ? [false] : [true, true, true, true],
    );
  });

  it("says a recount-complete paper is ready even when its shared texts fail", async () => {
    const sent = recordFailureReports();
    const waited = paper(DAY_1, { allowStimulusSets: true, later: false });
    const written: string[] = [];

    plan([waited]);

    vi.mocked(pickMockSetTargetsStep).mockImplementation(async ({ writes }) =>
      writes === waited.writes ? [{} as never] : [],
    );

    const error = new Error("The set writer gave up");
    vi.mocked(prepareItemSet).mockRejectedValueOnce(error);

    vi.mocked(writeMockQuestions)
      .mockReset()
      .mockImplementation(async ({ key }) => {
        written.push(key);
        return { failed: 0, written: 1 };
      });

    await expect(mockSupplyWorkflow(waitedRequest())).resolves.toBeUndefined();

    expect(written).toStrictEqual([DAY_1]);
    expect(checkMockSupplyStep).toHaveBeenCalledWith(GOAL_ID, { priority: DAY_1 });

    expect(sent).toStrictEqual([
      {
        error,
        key: "mockItemSets",
        operation: "Workflow branch failed",
        tags: { "workflow.name": undefined, "workflow.run_id": "test-run-id" },
      },
    ]);

    expect(streamedSteps(DAY_1).at(-1)).toBe("mockPaperReady:completed");
  });

  describe("the learner waiting for a paper", () => {
    beforeEach(() => {
      vi.mocked(writeMockQuestions).mockReset().mockResolvedValue({ failed: 0, written: 1 });
    });

    it("streams its texts, questions and listening, then says it's written", async () => {
      const recordings = { exam: {} as never, parts: [] };
      const waited = paper(DAY_1, { allowStimulusSets: true, later: false, recordings });

      vi.mocked(pickMockSetTargetsStep).mockResolvedValueOnce([{} as never]);
      vi.mocked(prepareItemSet).mockResolvedValueOnce("set");
      plan([waited], [waited], []);

      await mockSupplyWorkflow(waitedRequest());

      expect(createHook).toHaveBeenCalledWith({ token: `mock-paper:${GOAL_ID}:${DAY_1}` });

      expect(streamedSteps(DAY_1)).toStrictEqual([
        "writeMockTexts:started",
        "writeMockQuestions:started",
        "recordMockListening:started",
        "mockPaperReady:completed",
      ]);
    });

    it("reports only recording when questions are stocked and there are no shared texts", async () => {
      const recordings = { exam: {} as never, parts: [] };
      plan([paper(DAY_1, { later: false, recordings, writes: [] })], []);

      await mockSupplyWorkflow(waitedRequest());

      expect(streamedSteps(DAY_1)).toStrictEqual([
        "recordMockListening:started",
        "mockPaperReady:completed",
      ]);
    });

    it.each([
      { failure: null, outcome: ["mockPaperReady:completed"] },
      {
        failure: new Error("Written prompt provider unavailable"),
        outcome: ["workflowError:error"],
      },
    ])(
      "keeps the question step open until written supply settles ($outcome)",
      async ({ failure, outcome }) => {
        const sent = recordFailureReports();

        const writing = [
          {
            count: 1,
            goalId: GOAL_ID,
            taskKey: "policy",
            unit: "answer" as const,
            userId: "learner",
          },
        ];

        const waited = paper(DAY_1, { later: false, writes: [], writing });
        plan([waited], failure ? [waited] : []);

        const started = Promise.withResolvers<true>();
        const prompt = Promise.withResolvers<true>();

        vi.mocked(writeMockWritingPrompts).mockImplementationOnce(async () => {
          started.resolve(true);
          await prompt.promise;
        });

        const run = mockSupplyWorkflow(waitedRequest());
        await Promise.race([started.promise, run]);

        const stepsWhileWriting = streamedSteps(DAY_1);

        const readsWhileWriting = vi
          .mocked(listMockPrepWritesStep)
          .mock.calls.map(([input]) => input.only);

        if (failure && vi.mocked(writeMockWritingPrompts).mock.calls.length > 0) {
          prompt.reject(failure);
        } else {
          prompt.resolve(true);
        }

        await run;

        expect(writeMockWritingPrompts).toHaveBeenCalledExactlyOnceWith(writing);
        expect(stepsWhileWriting).toStrictEqual(["writeMockQuestions:started"]);
        expect(readsWhileWriting).not.toContain(DAY_1);

        expect(listMockPrepWritesStep).toHaveBeenCalledWith(
          expect.objectContaining({ only: DAY_1 }),
        );

        expect(streamedSteps(DAY_1)).toStrictEqual(["writeMockQuestions:started", ...outcome]);

        expect(sent.map(({ error }) => error)).toStrictEqual(failure ? [failure] : []);
      },
    );

    it("releases a paper's claim before writing the next paper", async () => {
      const next = paper(DAY_2, { alternative: true });
      plan([paper(DAY_1), next], [], [next], []);

      let releasesAtNextPaper = 0;

      vi.mocked(writeMockQuestions).mockImplementation(async ({ key }) => {
        if (key === DAY_2) {
          const claim = vi
            .mocked(createHook)
            .mock.results.find(
              (result) =>
                result.type === "return" && result.value.token === `mock-paper:${GOAL_ID}:${DAY_1}`,
            );

          releasesAtNextPaper = claim ? vi.mocked(claim.value.dispose).mock.calls.length : 0;
        }

        return { failed: 0, written: 1 };
      });

      await mockSupplyWorkflow({ ...waitedRequest(), later: true });

      expect(releasesAtNextPaper).toBe(1);
      expect(streamedSteps(DAY_1).at(-1)).toBe("mockPaperReady:completed");
      expect(streamedSteps(DAY_2).at(-1)).toBe("mockPaperReady:completed");
    });

    it("says the paper is still short when its questions didn't fill it", async () => {
      plan([paper(DAY_1, { later: false })], [paper(DAY_1, { later: false })]);

      await mockSupplyWorkflow(waitedRequest());

      expect(streamedSteps(DAY_1)).toStrictEqual([
        "writeMockQuestions:started",
        "workflowError:error",
      ]);
    });

    it("says it's written at once when a run before this one wrote it", async () => {
      plan([]);

      await mockSupplyWorkflow(waitedRequest());

      expect(streamedSteps(DAY_1)).toStrictEqual(["mockPaperReady:completed"]);
      expect(writeMockQuestions).not.toHaveBeenCalled();
    });

    it("ends the wait when question writing fails", async () => {
      const sent = recordFailureReports();
      const waited = paper(DAY_1, { later: false });
      plan([waited], [waited]);
      const error = new Error("Provider unavailable");
      vi.mocked(writeMockQuestions).mockRejectedValueOnce(error);

      await mockSupplyWorkflow(waitedRequest());

      expect(sent).toMatchObject([
        { error, key: "mockQuestions", operation: "Workflow branch failed" },
      ]);

      expect(streamedSteps(DAY_1)).toStrictEqual([
        "writeMockQuestions:started",
        "workflowError:error",
      ]);
    });

    it("leaves the stream to the run already writing the paper, which the wait follows", async () => {
      mockHookConflict(
        { returnValue: Promise.resolve(null), runId: "paper-writer" },
        { tokens: /^mock-paper:/u },
      );

      plan([paper(DAY_1, { later: false })]);

      await mockSupplyWorkflow(waitedRequest());

      expect(streamedSteps(DAY_1)).toStrictEqual([]);
      expect(writeMockQuestions).toHaveBeenCalledOnce();
    });

    it("streams each paper separately when a system run writes ahead", async () => {
      const alternative = paper(DAY_2, { alternative: true, writes: [] });
      vi.mocked(listExamSupplyGoalsStep).mockResolvedValueOnce([GOAL_ID]);
      plan([paper(SCHEDULED), alternative], [], [alternative], [alternative]);

      await mockSupplyWorkflow({ examBlueprintId: null, goalId: GOAL_ID, later: true });

      expect(createHook).toHaveBeenCalledWith({ token: `mock-paper:${GOAL_ID}:${SCHEDULED}` });
      expect(createHook).toHaveBeenCalledWith({ token: `mock-paper:${GOAL_ID}:${DAY_2}` });

      expect(streamedSteps(SCHEDULED)).toStrictEqual([
        "writeMockQuestions:started",
        "mockPaperReady:completed",
      ]);

      expect(streamedSteps(DAY_2)).toStrictEqual(["workflowError:error"]);
    });
  });

  it.each([
    { left: 2, reported: true, waited: false },
    { left: 1, reported: false, waited: false },
    { left: 2, reported: true, waited: true },
  ])(
    "reports a paper still missing $left of 2 questions after writing them: $reported (waited: $waited)",
    async ({ left, reported, waited }) => {
      const sent = recordFailureReports();
      const key = waited ? DAY_1 : SCHEDULED;
      const short = paper(key, { later: !waited, writes: [QUESTIONS] });

      const after = paper(key, {
        later: !waited,
        writes: [{ ...QUESTIONS, questionsPerSkill: left }],
      });

      vi.mocked(listExamSupplyGoalsStep).mockResolvedValueOnce([GOAL_ID]);
      vi.mocked(writeMockQuestions).mockResolvedValue({ failed: 0, written: 1 });
      plan([short], [after]);

      await mockSupplyWorkflow(
        waited ? waitedRequest() : { examBlueprintId: null, goalId: GOAL_ID, later: true },
      );

      expect(sent.map(({ operation }) => operation)).toStrictEqual(
        reported ? ["A mock paper is as short after its questions were written"] : [],
      );
    },
  );
});

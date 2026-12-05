import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateQuestions } from "../../evaluate/evaluate-questions";
import { decideFirstStep } from "./goal-tutor-search";

vi.mock("server-only", () => ({}));
vi.mock("./goal-tutor-search.prompt.md", () => ({ default: "Decide whether to search." }));
vi.mock("./goal-tutor-new-goal.prompt.md", () => ({ default: "Decide whether it's a new goal." }));

vi.mock("../../evaluate/evaluate-questions", () => ({ evaluateQuestions: vi.fn() }));

const SUCUMBENCIA = {
  areas: ["Ética profissional", "Direito Civil"],
  earlierQuestion: null,
  goal: "OAB 1ª fase",
  question: "o contrato pode dizer que a sucumbência vai pra empresa?",
  screen: undefined,
};

function verdict({ newGoal, search }: { newGoal: number; search: number }) {
  return {
    answers: {
      needsCurrentSource: { probability: search },
      startsNewGoal: { probability: newGoal },
    },
    latencyMs: 400,
    model: "typesafe-ai/jev",
    requestedModel: "typesafe-ai/jev",
    state: "",
    usage: { inputTokens: 0, outputTokens: 0 },
  } as unknown as Awaited<ReturnType<typeof evaluateQuestions>>;
}

describe(decideFirstStep, () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("searches first when the answer rests on facts that change", async () => {
    vi.mocked(evaluateQuestions).mockResolvedValueOnce(verdict({ newGoal: 0.05, search: 0.93 }));

    await expect(decideFirstStep(SUCUMBENCIA)).resolves.toStrictEqual({
      newGoal: false,
      search: true,
    });
  });

  it("asks both questions in one call, with the plan's areas", async () => {
    vi.mocked(evaluateQuestions).mockResolvedValueOnce(verdict({ newGoal: 0.91, search: 0.1 }));

    await expect(decideFirstStep(SUCUMBENCIA)).resolves.toStrictEqual({
      newGoal: true,
      search: false,
    });

    expect(evaluateQuestions).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        input: expect.objectContaining({ AREAS: "Ética profissional\nDireito Civil" }),
        questions: { needsCurrentSource: expect.any(Object), startsNewGoal: expect.any(Object) },
      }),
    );
  });

  it("leaves stable questions to the buddy's own judgment", async () => {
    vi.mocked(evaluateQuestions).mockResolvedValueOnce(verdict({ newGoal: 0.1, search: 0.08 }));

    await expect(decideFirstStep(SUCUMBENCIA)).resolves.toStrictEqual({
      newGoal: false,
      search: false,
    });
  });

  it("never holds the answer back when the classifier fails", async () => {
    vi.mocked(evaluateQuestions).mockRejectedValueOnce(new Error("Gateway unavailable"));

    await expect(decideFirstStep(SUCUMBENCIA)).resolves.toStrictEqual({
      newGoal: false,
      search: false,
    });
  });

  it("never holds the answer back when the classifier is slow", async () => {
    vi.useFakeTimers();

    vi.mocked(evaluateQuestions).mockReturnValueOnce(
      new Promise(() => {
        // Never answers.
      }),
    );

    const decision = decideFirstStep(SUCUMBENCIA);
    await vi.advanceTimersByTimeAsync(3000);

    await expect(decision).resolves.toStrictEqual({ newGoal: false, search: false });
  });
});

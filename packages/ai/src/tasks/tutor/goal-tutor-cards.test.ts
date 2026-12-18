import { type ModelMessage } from "ai";
import { describe, expect, it, vi } from "vitest";
import {
  type GoalTutorAppToolRequest,
  type GoalTutorAppToolResult,
  type GoalTutorPlanChangeResult,
  createCardTools,
} from "./goal-tutor-cards";
import { type PlanChangeRequest } from "./plan-change-requests";

const QUESTION: ModelMessage = { content: "tira as práticas e quero uma chamada", role: "user" };

const CALL: GoalTutorAppToolRequest = {
  area: null,
  country: null,
  goal: null,
  tool: "conversationCall",
  topic: null,
};

const OFFERED: GoalTutorAppToolResult = {
  offered: { minutes: [1, 2] },
  status: "offered",
  tool: "conversationCall",
};

const PROPOSED: GoalTutorPlanChangeResult = {
  cautions: [],
  changes: "no practice after lessons",
  effect: null,
  entries: [{ kind: "setPractice", result: "included" }],
  officialExamDate: null,
  status: "proposed",
};

const CHANGES: PlanChangeRequest[] = [
  {
    activities: null,
    aim: null,
    amount: "off",
    areas: null,
    bias: null,
    date: null,
    days: null,
    focus: null,
    fullCourse: null,
    kind: "setPractice",
    lessons: null,
    mockCadence: null,
    off: null,
    start: null,
    until: null,
    words: null,
    writtenCadence: null,
  },
];

const OPTIONS = { context: {}, messages: [QUESTION], toolCallId: "call" };

function setup(change: GoalTutorPlanChangeResult = PROPOSED) {
  const offerAppTool = vi.fn(async () => OFFERED);
  const proposeChange = vi.fn(async () => ({ plan: change, teaching: null }));

  const tools = createCardTools({
    countUnmetRequest: vi.fn(),
    draw: vi.fn(),
    offerAppTool,
    proposeChange,
  });

  const runChange = async () => {
    const result = await tools.proposeChange.execute?.(
      { changes: CHANGES, teaching: null },
      OPTIONS,
    );

    return result && "plan" in result ? result.plan : null;
  };

  const runOffer = () => tools.offerAppTool.execute?.(CALL, OPTIONS);

  return { offerAppTool, proposePlanChange: proposeChange, runChange, runOffer };
}

describe("cards in one message", () => {
  it("shows a plan change and a feature together, in either order", async () => {
    const { runChange, runOffer } = setup();
    const [offer, change] = await Promise.all([runOffer(), runChange()]);

    expect(offer).toBe(OFFERED);
    expect(change).toStrictEqual(PROPOSED);
  });

  it("holds every plan change in one card, so a second call is refused", async () => {
    const { proposePlanChange, runChange } = setup();

    await expect(runChange()).resolves.toStrictEqual(PROPOSED);

    await expect(runChange()).resolves.toStrictEqual({
      reason: "onePerMessage",
      status: "notPossible",
    });

    expect(proposePlanChange).toHaveBeenCalledOnce();
  });

  it("leaves the plan card free when a change showed none", async () => {
    const { proposePlanChange, runChange } = setup({ status: "notUnderstood" });

    await runChange();
    await runChange();

    expect(proposePlanChange).toHaveBeenCalledTimes(2);
  });

  it("shows one feature when a message offers two", async () => {
    const { offerAppTool, runOffer } = setup();
    const [first, second] = await Promise.all([runOffer(), runOffer()]);

    expect(first).toBe(OFFERED);
    expect(second).toMatchObject({ reason: "onePerMessage" });
    expect(offerAppTool).toHaveBeenCalledOnce();
  });
});

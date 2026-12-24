import { type ClassChange, changeSchoolClass } from "@zoonk/ai/tasks/schools/change-school-class";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeMathTeacher } from "../_test-utils/math-teacher";
import { askPlanChange } from "./ask-plan-change";
import { getPlan } from "./get-plan";

vi.mock("@zoonk/ai/tasks/schools/change-school-class", () => ({ changeSchoolClass: vi.fn() }));

const SHORTER: ClassChange = {
  activity: null,
  ahead: null,
  behind: null,
  bring: null,
  fits: true,
  goal: null,
  hasCheck: true,
  hasWorksheet: false,
  mistakes: null,
  steps: [
    { minutes: 5, was: 1, words: null },
    { minutes: 22, was: 2, words: null },
    { minutes: 8, was: 4, words: null },
  ],
};

function answerWith(data: ClassChange) {
  vi.mocked(changeSchoolClass).mockResolvedValue({
    data,
    provenance: {} as never,
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

async function readContent(sessionId: string) {
  const answer = await getPlan({ sessionId });
  return answer.status === "ready" ? answer.data.content : null;
}

describe(askPlanChange, () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-09-14T11:00:00Z"), toFake: ["Date"] });
    vi.mocked(changeSchoolClass).mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("changes the school's copy to what was asked, once for each page", async () => {
    const { planOne } = await makeMathTeacher();
    const sessionId = await planOne();
    const asked = { revision: 0, said: "I only have 35 minutes", sessionId };
    answerWith(SHORTER);

    await expect(askPlanChange(asked)).resolves.toMatchObject({ status: "ready" });

    await expect(readContent(sessionId)).resolves.toMatchObject({
      hasWorksheet: false,
      minutes: 35,
    });

    // The other tab still shows the plan as it was, so it hears that first, and no model is asked again.
    await expect(askPlanChange(asked)).resolves.toStrictEqual({
      reason: "changedElsewhere",
      status: "refused",
    });

    expect(changeSchoolClass).toHaveBeenCalledOnce();
  });

  it("changes nothing for something that isn't about the class, or when no answer comes", async () => {
    const { planOne } = await makeMathTeacher();
    const sessionId = await planOne();
    const before = await readContent(sessionId);
    const asked = { revision: 0, said: "Write my report cards", sessionId };

    answerWith({ ...SHORTER, fits: false });

    await expect(askPlanChange(asked)).resolves.toMatchObject({ reason: "notAboutThis" });

    vi.mocked(changeSchoolClass).mockRejectedValue(new Error("No model answered"));

    await expect(askPlanChange(asked)).resolves.toMatchObject({ reason: "failed" });

    await expect(readContent(sessionId)).resolves.toStrictEqual(before);
  });
});

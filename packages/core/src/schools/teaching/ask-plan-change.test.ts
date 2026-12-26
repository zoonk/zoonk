import { type ClassChange, changeSchoolClass } from "@zoonk/ai/tasks/schools/change-school-class";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeMathTeacher } from "../_test-utils/math-teacher";
import { changeSchool } from "../access/run-school-capability";
import { askPlanChange } from "./ask-plan-change";
import { changePlanLinks } from "./change-plan";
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

  it("keeps a teacher's link beside its step when the class gets shorter, and on a newer look at it", async () => {
    const { items, planOne } = await makeMathTeacher();
    const sessionId = await planOne();

    const add = (step: number, url: string, revision: number) =>
      changeSchool(changePlanLinks, {
        links: [{ step, title: "Half a pizza", url }],
        planId: items.planId,
        revision,
        sessionId,
      });

    await expect(add(3, "data:text/html,hello", 0)).resolves.toMatchObject({ status: "invalid" });

    await expect(add(40, "https://video.example/pizza", 0)).resolves.toMatchObject({
      reason: "notThere",
    });

    await add(3, "https://video.example/pizza", 0);
    answerWith(SHORTER);
    await askPlanChange({ revision: 1, said: "I only have 35 minutes", sessionId });

    // The third step left, so what was fourth is third.
    const content = await readContent(sessionId);

    expect(content?.links).toStrictEqual([
      { step: 2, title: "Half a pizza", url: "https://video.example/pizza" },
    ]);

    // What a model reads of the class has no address in it.
    expect(JSON.stringify(vi.mocked(changeSchoolClass).mock.calls)).not.toContain("video.example");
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

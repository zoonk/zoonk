import { describe, expect, it } from "vitest";
import { readLanguageAim, toLanguageAimView } from "./language-aims";

describe(toLanguageAimView, () => {
  it("a half-band aim keeps its label beside the band its choice matches", () => {
    const view = toLanguageAimView({
      details: { level: "none", targetScore: "B1+" },
      targetLanguage: "en",
    });

    expect(view.aim).toBe("B1");
    expect(view.label).toBe("B1+");
    expect(view.choices.map((choice) => choice.aim)).toContain("B1");
  });
});

describe(readLanguageAim, () => {
  it.each([
    { aim: "A2", details: { level: "none", targetScore: "A2" } },
    { aim: "A2", details: { level: "basic", targetScore: "A2" } },
    { aim: "B2", details: { level: "intermediate", targetScore: "A2" } },
    { aim: "B2", details: { level: "intermediate", targetScore: "B1" } },
    { aim: "C1", details: { level: "advanced", targetScore: "A2" } },
    { aim: "C2", details: { level: "C2", targetScore: "C2" } },
    {
      aim: "B1",
      details: { level: "intermediate", levelTest: { planningStart: 0 }, targetScore: "B1" },
    },
    { aim: "B2", details: { level: "basic", levelTest: { planningStart: 2 }, targetScore: "B1" } },
    { aim: null, details: { level: "intermediate" } },
  ])("aims $details.targetScore at $aim past where the plan starts", ({ aim, details }) => {
    expect(readLanguageAim(details)).toBe(aim);
  });
});

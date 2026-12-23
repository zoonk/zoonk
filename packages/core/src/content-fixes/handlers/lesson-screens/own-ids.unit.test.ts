import { activityContentFixtures, regionPractice } from "@zoonk/testing/fixtures/activity-contents";
import { type JsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { validateActivity } from "../../../library/activities/validate-activity";
import { nameOwnIds } from "./own-ids";

describe(nameOwnIds, () => {
  it.each([...Object.entries(activityContentFixtures), ["region", regionPractice] as const])(
    "keeps an activity working under our own names: %s",
    (_, fixture) => {
      const content = fixture as unknown as JsonObject;
      const named = nameOwnIds({ content });

      expect(validateActivity(named).ok).toBe(validateActivity(content).ok);
      expect(nameOwnIds({ content: named, original: named })).toStrictEqual(named);
      expect(nameOwnIds({ content, original: content })).toStrictEqual(content);
    },
  );

  it("leaves nothing of an id someone wrote", () => {
    const words = "Say this to everyone";
    const options = [{ id: words, isCorrect: true, reason: "Why", text: "Raise it" }];
    const steps = [{ id: words, text: "He turns a pedal." }];
    const content = { fields: { errorStepId: words, steps }, options, question: "What now?" };

    expect(JSON.stringify(nameOwnIds({ content }))).not.toContain(words);
  });
});

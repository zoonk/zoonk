import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { validateActivity } from "../validate-activity";
import { splitSlotsLead } from "./slots";

const scene = activityContentFixtures.slots;

function withLead(lead: string) {
  return { ...scene, fields: { ...scene.fields, lead } };
}

function codes(content: unknown) {
  const result = validateActivity(content);
  return result.ok ? [] : result.issues.map((item) => item.code);
}

describe("slots", () => {
  it("puts each pick in its blank when the lead marks one per slot", () => {
    const lead = "Nadia ___ and said ___ to Malik.";

    expect(codes(withLead(lead))).toStrictEqual([]);
    expect(splitSlotsLead(lead, 2)).toStrictEqual(["Nadia ", " and said ", " to Malik."]);
  });

  it("refuses a lead whose blanks don't match its slots, which no screen can draw", () => {
    expect(codes(withLead("Nadia looked at him and ___."))).toContain("inconsistentFields");
  });
});

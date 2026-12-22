import { describe, expect, it } from "vitest";
import { hasPersonalDetails } from "./personal-details";

const person = {
  companyText: "Works with ISO 9001 and up to 500 seats",
  names: ["Marisol Quill"],
  personText: "At 9 am our 12.600 visits, order 48213. We use ISO 9001.",
};

describe(hasPersonalDetails, () => {
  it.each([
    ["Handle 12,600 visits at once"],
    ["Find order 48213"],
    ["Track 48213, 3 days late"],
    ["Follow up on 48213. 2 weeks is too long"],
    ["Refund order #48213-B"],
    ["Help Marisol keep a store open"],
    ["Write to me@quill.example"],
  ])("keeps %s from being shared", (text) => {
    expect(hasPersonalDetails({ ...person, shared: ["Keep checkout fast", text] })).toBe(true);
  });

  it.each([["Keep checkout fast at 9 am"], ["Get ready for ISO 9001"]])(
    "lets everyone read %s",
    (text) => {
      expect(hasPersonalDetails({ ...person, shared: [text] })).toBe(false);
    },
  );
});

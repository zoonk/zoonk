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

  it.each([
    ["田中 太郎", "田中様の請求書を送る"],
    ["김민수", "김민수님의 환불 처리하기"],
    ["กิตติ", "Refund กิตติ"],
    ["Jo Li", "Refund Jo Li"],
  ])("keeps the name of %s from being shared", (name, text) => {
    expect(hasPersonalDetails({ ...person, names: [name], shared: [text] })).toBe(true);
  });

  it.each([
    ["リン", "リンクが開かないのを直す"],
    ["maria@papertrail.com", "Falar com um atendente"],
    ["Ana de Souza", "Mudar a data de entrega"],
  ])("doesn't take a word for the name of %s", (name, text) => {
    expect(hasPersonalDetails({ ...person, names: [name], shared: [text] })).toBe(false);
  });

  it.each([["Keep checkout fast at 9 am"], ["Get ready for ISO 9001"]])(
    "lets everyone read %s",
    (text) => {
      expect(hasPersonalDetails({ ...person, shared: [text] })).toBe(false);
    },
  );
});

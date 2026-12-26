import { describe, expect, it } from "vitest";
import { type RequirementFacts } from "../../../requirements/applies-to";
import { type Requirement } from "../../../requirements/requirement-contract";
import { findLawCard, requirements } from "../../../requirements/requirements";
import { type NeedsInput, leastSeconds, listNeeds } from "./list-needs";

const [CARD] = requirements;
const BRAZIL: RequirementFacts = { place: { country: "BR" } };
const from = [{ article: "1", text: "law" }];
const SIGNED = { cameOn: "2026-04-08", fileUrl: "https://files.example/sheet.jpg" };

function law(attrs: Partial<Requirement>): Requirement {
  if (!CARD) {
    throw new Error("There's no card to start from");
  }

  return { ...CARD, ...attrs };
}

function needs({
  read = 0,
  work,
  ...attrs
}: Partial<Omit<NeedsInput, "work">> & { read?: number; work?: Partial<NeedsInput["work"]> } = {}) {
  return listNeeds({
    assignment: { checkerId: null },
    card: null,
    channels: null,
    company: { callsOn: true, chatsOn: true },
    facts: BRAZIL,
    hasEditions: true,
    isFirstTime: true,
    isTicked: false,
    isWritten: true,
    parts: [0, 1, 2].map((position) => ({
      doneAt: position < read ? new Date() : null,
      isCheck: position === 2,
      isOptional: false,
      seconds: 1200,
    })),
    training: { companyFacts: null, mark: 80, policyHash: null },
    ...attrs,
    work: {
      confirmedById: null,
      kind: "training",
      practicedOn: null,
      result: null,
      signature: null,
      taughtOn: null,
      ...work,
    },
  });
}

describe("what a course waits for", () => {
  it("is nothing for whoever proved they know it, unless a law asks for the course", () => {
    const lasting = (minutes: number) =>
      law({
        groups: (CARD?.groups ?? []).map((group) => ({
          ...group,
          lasts: [{ from, kind: "says", minutes }],
          reaches: [],
        })),
      });

    const hour = lasting(60);
    const twoHours = lasting(120);
    const passed = { work: { result: "passed" } } as const;

    expect(needs(passed)).toStrictEqual([]);
    expect(needs({ ...passed, card: law({}), read: 1 })).toStrictEqual(["lessons"]);
    expect(needs({ ...passed, card: law({}), read: 3 })).toStrictEqual([]);
    expect(needs({ ...passed, card: hour })).toStrictEqual(["lessons"]);
    expect(needs({ ...passed, card: hour, read: 3 })).toStrictEqual([]);
    expect(needs({ ...passed, card: twoHours, read: 3 })).toStrictEqual(["time"]);
  });

  it("is also a day in the room and a sheet signed by hand, where the law wants them", () => {
    const done = { card: findLawCard("br-machines"), facts: BRAZIL, read: 3 };

    expect(needs({ ...done, work: { result: "passed" } })).toStrictEqual([
      "inPerson",
      "signedSheet",
    ]);

    expect(
      needs({
        ...done,
        work: { result: "passed", signature: { sheet: SIGNED }, taughtOn: new Date() },
      }),
    ).toStrictEqual([]);
  });

  it("is nothing more for whoever was taught the company’s own course in a room, but what they do themselves", () => {
    const work = { taughtOn: new Date() };

    expect(needs({ work })).toStrictEqual([]);
    expect(needs({ channels: ["chat"], work })).toStrictEqual(["practice"]);

    expect(
      needs({ training: { companyFacts: null, mark: 80, policyHash: "how-we-refund" }, work }),
    ).toStrictEqual(["signature"]);

    expect(needs({ card: law({}), read: 1, work })).toContain("lessons");
  });

  it("is their company’s own words once the lessons are over, also with a conversation left for later", () => {
    const words = {
      companyFacts: { words: { reportingChannel: "Ask Elena" } },
      mark: 80,
      policyHash: null,
    };

    const course = { channels: ["chat"] as const, training: words };

    expect(needs({ ...course, read: 1 })).toStrictEqual([
      "practice",
      "lessons",
      "companyWords",
      "check",
    ]);

    expect(needs({ ...course, read: 2 })).toStrictEqual(["companyWords", "check", "practice"]);
  });

  it("is only the day in the room, and its sheet, for a law we have no course for", () => {
    const heights = {
      card: findLawCard("br-heights"),
      facts: BRAZIL,
      hasEditions: false,
      parts: [],
      training: { companyFacts: null, mark: null, policyHash: null },
    };

    expect(needs(heights)).toStrictEqual(["inPerson", "signedSheet"]);
    expect(needs({ ...heights, work: { taughtOn: new Date() } })).toStrictEqual(["signedSheet"]);
  });

  it("asks for the hours of the company’s own city, and more of whoever leads", () => {
    const card = findLawCard("us-harassment-illinois");
    const chicago = { city: "Chicago", country: "US", region: "IL" };

    const leastIn = (facts: RequirementFacts) => leastSeconds({ card, facts, isFirstTime: true });

    expect(leastIn({ groups: ["everybody"], place: chicago })).toBe(7200);
    expect(leastIn({ groups: ["everybody", "managers"], place: chicago })).toBe(10_800);
    expect(leastIn({ groups: ["everybody"], place: { country: "US", region: "IL" } })).toBeNull();
  });

  it("asks for a call center’s four hours the first time only", () => {
    const calls = { card: findLawCard("br-call-center"), facts: BRAZIL };

    expect(leastSeconds({ ...calls, isFirstTime: true })).toBe(14_400);
    expect(leastSeconds({ ...calls, isFirstTime: false })).toBeNull();
  });

  it("asks for a part in person only in the country that wants it", () => {
    const office = { card: findLawCard("eu-office-safety"), read: 3 };
    const passed = { result: "passed" as const };

    expect(needs({ ...office, facts: { place: { country: "DE" } }, work: passed })).toStrictEqual([
      "inPerson",
    ]);

    expect(needs({ ...office, facts: { place: { country: "FR" } }, work: passed })).toStrictEqual(
      [],
    );
  });

  it("asks no test of whoever began a course before it had one", () => {
    const parts = [{ doneAt: new Date(), isCheck: false, isOptional: false, seconds: 60 }];

    expect(needs({ parts })).toStrictEqual([]);
    expect(needs({ parts: [] })).toStrictEqual(["lessons", "check"]);
  });

  it("leaves out lessons nobody has to take, and a phone call where only chat is on", () => {
    const parts = [
      { doneAt: new Date(), isCheck: false, isOptional: false, seconds: 60 },
      { doneAt: null, isCheck: false, isOptional: true, seconds: 0 },
    ];

    const training = { companyFacts: null, mark: null, policyHash: null };

    expect(needs({ parts, training })).toStrictEqual([]);

    const onlyCalls = { company: { callsOn: true, chatsOn: false }, parts, training };

    expect(needs({ ...onlyCalls, channels: ["phone"] })).toStrictEqual(["practice"]);
    expect(needs({ ...onlyCalls, channels: ["chat"] })).toStrictEqual([]);
  });

  it("is never over for a language, whose end the company isn't told", () => {
    expect(needs({ isTicked: true, work: { kind: "language" } })).toStrictEqual(["tick"]);
  });
});

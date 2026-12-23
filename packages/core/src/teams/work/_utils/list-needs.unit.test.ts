import { describe, expect, it } from "vitest";
import { type Requirement } from "../../../requirements/requirement-contract";
import { requirements } from "../../../requirements/requirements";
import { type NeedsInput, listNeeds } from "./list-needs";

const [CARD] = requirements;
const from = [{ article: "1", text: "law" }];
const SIGNED = { at: "2026-04-08T15:00:00.000Z", fileUrl: "https://files.example/sheet.jpg" };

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
    hasEditions: true,
    isTicked: false,
    parts: [0, 1, 2].map((position) => ({
      doneAt: position < read ? new Date() : null,
      isCheck: position === 2,
      isOptional: false,
      seconds: 1200,
    })),
    training: { mark: 80, policyHash: null },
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
  it("is nothing for whoever proved they know it, unless a law fixes the time", () => {
    const hour = law({ time: { minimum: [{ from, minutes: 60 }], words: { en: "An hour" } } });
    const twoHours = law({ time: { minimum: [{ from, minutes: 120 }], words: { en: "Two" } } });
    const passed = { work: { result: "passed" } } as const;

    expect(needs(passed)).toStrictEqual([]);
    expect(needs({ ...passed, card: hour })).toStrictEqual(["lessons"]);
    expect(needs({ ...passed, card: hour, read: 3 })).toStrictEqual([]);
    expect(needs({ ...passed, card: twoHours, read: 3 })).toStrictEqual(["time"]);
  });

  it("is also a day in the room and a sheet signed by hand, where the law wants them", () => {
    const machines = law({
      asks: [
        {
          by: "person",
          from,
          id: "practice",
          who: { en: "Somebody qualified" },
          words: { en: "Practice on the machine" },
        },
      ],
      places: [{ country: "BR" }],
      proof: {
        keep: [],
        shows: [{ fields: ["personName", "personSignature"], from }],
        words: { en: "A certificate" },
      },
    });

    const done = { card: machines, read: 3 };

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

    // Elsewhere the same fields come from the record itself.
    expect(
      needs({
        ...done,
        card: { ...machines, places: [{ country: "US" }] },
        work: { result: "passed", taughtOn: new Date() },
      }),
    ).toStrictEqual([]);
  });

  it("leaves out lessons nobody has to take, and a phone call where only chat is on", () => {
    const parts = [
      { doneAt: new Date(), isCheck: false, isOptional: false, seconds: 60 },
      { doneAt: null, isCheck: false, isOptional: true, seconds: 0 },
    ];

    const training = { mark: null, policyHash: null };

    expect(needs({ parts, training })).toStrictEqual([]);

    const onlyCalls = { company: { callsOn: true, chatsOn: false }, parts, training };

    expect(needs({ ...onlyCalls, channels: ["phone"] })).toStrictEqual(["practice"]);
    expect(needs({ ...onlyCalls, channels: ["chat"] })).toStrictEqual([]);
  });

  it("is never over for a language, whose end the company isn't told", () => {
    expect(needs({ isTicked: true, work: { kind: "language" } })).toStrictEqual(["tick"]);
  });
});

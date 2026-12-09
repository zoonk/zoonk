import { describe, expect, it } from "vitest";
import { pathChangeInputSchema } from "../path-plan-contract";
import { parsePlanChangePayload, toPlanChangePayload } from "./plan-change-payload";

function acceptsPartName(name: string): boolean {
  return pathChangeInputSchema.safeParse({
    operations: [
      {
        areas: ["Natural sciences"],
        kind: "focusAreas",
        parts: [{ area: "Natural sciences", name, skillIds: ["skill-1"] }],
      },
    ],
    timeZone: "America/Sao_Paulo",
  }).success;
}

describe(parsePlanChangePayload, () => {
  it("saves and reads a focus change whose joined part name runs long", () => {
    const operation = {
      areas: ["Natural sciences"],
      kind: "focusAreas" as const,
      parts: [
        {
          area: "Natural sciences",
          name: "Cell biology, molecular genetics, heredity and biotechnology. ".repeat(6).trim(),
          skillIds: ["skill-1"],
        },
      ],
    };

    const saved = toPlanChangePayload({ operations: [operation], source: "tutor" });

    expect(parsePlanChangePayload(saved).operations).toStrictEqual([operation]);
  });

  it("caps a part's name only in what a client sends", () => {
    expect(acceptsPartName("x".repeat(80))).toBe(true);
    expect(acceptsPartName("x".repeat(81))).toBe(false);
  });

  it("keeps a mixed old proposal's operations so the retired one can invalidate it", () => {
    const operations = [
      { areas: ["Math"], kind: "focusAreas" },
      { kind: "setDailyMinutes", minutes: 30 },
    ];

    expect(parsePlanChangePayload({ operations }).operations).toStrictEqual(operations);
  });
});

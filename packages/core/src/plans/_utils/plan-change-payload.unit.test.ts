import { describe, expect, it } from "vitest";
import { pathChangeInputSchema } from "../path-plan-contract";
import { parsePlanChangePayload, toPlanChangePayload } from "./plan-change-payload";
import { toPlanChangeView } from "./plan-change-view";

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

  it("keeps a stored review change readable when it also held a retired practice choice", () => {
    const practice = { amount: "less", kind: "setPractice", until: null } as const;
    const review = { kind: "setReview", off: true, until: null } as const;
    const payload = toPlanChangePayload({ operations: [practice, review], source: "learner" });

    const view = toPlanChangeView({
      change: {
        createdAt: new Date(),
        id: crypto.randomUUID(),
        kind: "edited",
        payload,
        reason: "",
        status: "applied",
      },
      goal: { kind: "learn", targetLanguage: null },
      planVersion: 2,
    });

    expect(view.operations).toStrictEqual([review]);
    expect(pathChangeInputSchema.safeParse({ operations: [practice] }).success).toBe(true);
  });
});

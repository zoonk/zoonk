import {
  distributionDomain,
  handleStep,
} from "@zoonk/core/library/activities/distribution-controls";
import { describe, expect, it } from "vitest";

const iq = { kind: "normal", mean: 100, sd: 15 } as const;

describe(distributionDomain, () => {
  it("covers three and a half SDs, stretched to reach the target and handles", () => {
    expect(
      distributionDomain({
        distribution: iq,
        handles: { from: 90, to: 110 },
        target: { from: 70, to: 130 },
      }),
    ).toStrictEqual([47.5, 152.5]);

    expect(
      distributionDomain({
        distribution: iq,
        handles: { from: 90, to: 110 },
        target: { from: 40, to: 130 },
      })[0],
    ).toBe(40);
  });
});

describe(handleStep, () => {
  it("gets finer when the target needs it", () => {
    const fields = {
      distribution: iq,
      handles: { from: 90, to: 110 },
      target: { from: 71, to: 130 },
    };

    expect(handleStep({ ...fields, domain: distributionDomain(fields) })).toBe(1);
  });
});

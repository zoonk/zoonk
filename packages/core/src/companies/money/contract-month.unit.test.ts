import { describe, expect, it } from "vitest";
import { getContractMonth } from "./contract-month";

const at = (value: string) => new Date(value);

describe(getContractMonth, () => {
  it("runs on the contract's own days, and changes on their first moment", () => {
    const startsAt = at("2027-01-15T03:00:00Z");

    expect(getContractMonth({ now: startsAt, startsAt })).toStrictEqual({
      endsAt: at("2027-02-15T03:00:00Z"),
      startsAt,
    });

    expect(getContractMonth({ now: at("2028-02-15T02:59:59Z"), startsAt })).toStrictEqual({
      endsAt: at("2028-02-15T03:00:00Z"),
      startsAt: at("2028-01-15T03:00:00Z"),
    });
  });

  it("goes back to the 31st after a shorter month, and leaves no day out", () => {
    const startsAt = at("2027-01-31T00:00:00Z");
    const february = getContractMonth({ now: at("2027-02-28T12:00:00Z"), startsAt });

    expect(february).toStrictEqual({
      endsAt: at("2027-03-31T00:00:00Z"),
      startsAt: at("2027-02-28T00:00:00Z"),
    });

    expect(getContractMonth({ now: at("2027-02-27T12:00:00Z"), startsAt }).endsAt).toStrictEqual(
      february.startsAt,
    );
  });
});

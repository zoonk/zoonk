import { describe, expect, it } from "vitest";
import { getContractMonth } from "./contract-month";

const SAO_PAULO = "America/Sao_Paulo";

const at = (value: string) => new Date(value);

describe(getContractMonth, () => {
  it("runs on the contract's own days, and changes on their first moment", () => {
    const startsAt = at("2027-01-15T03:00:00Z");

    expect(getContractMonth({ now: startsAt, startsAt, timeZone: SAO_PAULO })).toStrictEqual({
      endsAt: at("2027-02-15T03:00:00Z"),
      startsAt,
    });

    expect(
      getContractMonth({ now: at("2028-02-15T02:59:59Z"), startsAt, timeZone: SAO_PAULO }),
    ).toStrictEqual({ endsAt: at("2028-02-15T03:00:00Z"), startsAt: at("2028-01-15T03:00:00Z") });
  });

  it("goes back to the 31st after a shorter month, and leaves no day out", () => {
    const startsAt = at("2027-01-31T00:00:00Z");

    const february = getContractMonth({
      now: at("2027-02-28T12:00:00Z"),
      startsAt,
      timeZone: "UTC",
    });

    expect(february).toStrictEqual({
      endsAt: at("2027-03-31T00:00:00Z"),
      startsAt: at("2027-02-28T00:00:00Z"),
    });

    expect(
      getContractMonth({ now: at("2027-02-27T12:00:00Z"), startsAt, timeZone: "UTC" }).endsAt,
    ).toStrictEqual(february.startsAt);
  });

  it("starts each month on the same day of a calendar ahead of ours, before and after its clocks change", () => {
    const berlin = { startsAt: at("2027-02-28T23:00:00Z"), timeZone: "Europe/Berlin" };

    expect(getContractMonth({ ...berlin, now: at("2027-03-29T12:00:00Z") })).toStrictEqual({
      endsAt: at("2027-03-31T22:00:00Z"),
      startsAt: berlin.startsAt,
    });
  });
});

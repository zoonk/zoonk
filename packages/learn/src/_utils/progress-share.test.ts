import { describe, expect, it } from "vitest";
import { formatProgressShare } from "./progress-share";

const formatShare = (share: number, digits = 0) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: digits, style: "percent" }).format(share);

const read = (share: number) => formatProgressShare({ formatShare, share });

describe(formatProgressShare, () => {
  it("moves with every stage of a long plan", () => {
    expect(read(0.0027)).toBe("0.3%");
    expect(read(0.0054)).toBe("0.5%");
    expect(read(0.0081)).toBe("0.8%");
    expect(read(0.02)).toBe("2%");
  });

  it("is whole from 10%", () => {
    expect(read(0.0996)).toBe("10%");
    expect(read(0.1)).toBe("10%");
    expect(read(0.146)).toBe("15%");
  });

  it("never says a begun share is 0%, beside a bar that shows it", () => {
    expect(read(0.0003)).toBe("<0.1%");
    expect(read(0)).toBe("0%");
  });

  it("says a share nearly done is over 99%, never 100% before all of it is", () => {
    expect(read(0.995)).toBe(">99%");
    expect(read(0.9999)).toBe(">99%");
    expect(read(1)).toBe("100%");
  });
});

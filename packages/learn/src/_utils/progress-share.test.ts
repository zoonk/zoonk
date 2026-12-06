import { describe, expect, it } from "vitest";
import { formatProgressShare } from "./progress-share";

const formatShare = (share: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0, style: "percent" }).format(share);

describe(formatProgressShare, () => {
  it("says a begun share is under 1%, never 0% beside a bar that shows it", () => {
    expect(formatProgressShare({ formatShare, share: 0.003 })).toBe("<1%");
    expect(formatProgressShare({ formatShare, share: 0.0049 })).toBe("<1%");
  });

  it("says a share nearly done is over 99%, never 100% before all of it is", () => {
    expect(formatProgressShare({ formatShare, share: 0.995 })).toBe(">99%");
    expect(formatProgressShare({ formatShare, share: 0.9999 })).toBe(">99%");
    expect(formatProgressShare({ formatShare, share: 1 })).toBe("100%");
  });
});

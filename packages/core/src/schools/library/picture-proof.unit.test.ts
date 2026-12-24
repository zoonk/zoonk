import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isSignedPicture, signPicture } from "./picture-proof";

const PATHNAME = "images/one-school/river.webp";
const NOW = new Date("2026-09-16T14:00:00.000Z");

describe("the address of a school's own picture", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opens that picture for a week at least and two at most", () => {
    vi.useFakeTimers({ now: NOW });
    const pathname = PATHNAME;
    const proof = signPicture(pathname);

    const others = [
      { pathname: PATHNAME.replace("river", "lake"), proof },
      { pathname, proof: proof.replace(/^\d+/u, "99999") },
      { pathname, proof: "" },
    ];

    expect(others.map((sent) => isSignedPicture(sent))).toStrictEqual([false, false, false]);

    const opensAfter = (days: number) => {
      vi.setSystemTime(NOW.getTime() + days * MS_PER_DAY);
      return isSignedPicture({ pathname, proof });
    };

    expect([0, 7, 15].map((days) => opensAfter(days))).toStrictEqual([true, true, false]);
  });
});

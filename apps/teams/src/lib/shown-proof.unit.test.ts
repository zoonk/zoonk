import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { getProofFilePath, getProofPath, readProofFile, readShown } from "./shown-proof";

const COMPANY = "/c/finch/required/inspector";

/** The parts of an address, as Next hands them to a page. */
function toParts(path: string, start = COMPANY): string[] {
  return path.slice(start.length).split("/").filter(Boolean);
}

describe("What an address of records shows", () => {
  it("is what was picked, whatever a training is called", () => {
    const team = { groupId: randomUUID() };
    const year = { from: "2026-01-01", to: "2026-12-31" };

    const picked = [
      {},
      { trainingIds: [randomUUID()] },
      { trainingIds: [randomUUID()], ...team, ...year },
      { looseTitle: "Fire/smoke, 100% of it: what now?", ...team },
      { looseTitle: "team" },
    ];

    for (const shown of picked) {
      expect(readShown(toParts(getProofPath("finch", shown)))).toStrictEqual(shown);

      for (const isWhole of [false, true]) {
        const path = getProofFilePath({ company: "finch", isWhole, shown });

        expect(readProofFile(toParts(path, "/c/finch/proof"))).toStrictEqual({ isWhole, shown });
      }
    }
  });

  it("is nothing where a choice can't be read, and never everybody's records", () => {
    const unread = [
      ["training"],
      ["training", "forklifts"],
      ["team", "support"],
      ["year", "26"],
      ["named", ""],
      ["person", randomUUID()],
      ["training", randomUUID(), "team"],
    ];

    for (const parts of unread) {
      expect(readShown(parts)).toBeNull();
    }
  });
});

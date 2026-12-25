import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { markRows } from "../_test-utils/company-rows";
import { CHANGES } from "../_test-utils/operations";
import { makeTeamsWorld } from "../_test-utils/teams-world";

/** Working days and laws with a date answer by the day it is. */
const A_WEDNESDAY = new Date("2026-12-16T15:00:00Z");

/** By name, with why nothing is written for whoever may. */
const WRITES_NOTHING: Partial<Record<string, string>> = {
  openColleagueCode: "Only a wrong code is written down",
};

describe("what a change does", () => {
  beforeAll(() => {
    vi.useFakeTimers({ now: A_WEDNESDAY, toFake: ["Date"] });
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  describe.each(CHANGES)("$name", ({ ask, by, chosen, name }) => {
    beforeEach(() => {
      signUploadPlaces();
    });

    it("does it for somebody who may", async () => {
      const persona = chosen.as ?? by;
      const world = await makeTeamsWorld({ hasOwnThings: true, isPaid: chosen.isPaid ?? true });
      const sent = await chosen.input(world, persona);
      const before = await markRows(world.organizationId);

      await expect(ask(world, persona, sent)).resolves.toMatchObject({ status: "ready" });

      const after = await markRows(world.organizationId);

      expect(after === before).toBe(name in WRITES_NOTHING);
    });
  });
});

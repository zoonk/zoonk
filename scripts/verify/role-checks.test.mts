import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { type RoleFacts, roleFindings } from "./role-checks.mts";

const EMPTY: RoleFacts = { backLinksWithoutText: 0, gates: 0, unmarkedEyebrows: [] };

describe("named role checks", () => {
  it("allows one gate, a named back link and the shared pieces", () => {
    assert.deepEqual(roleFindings({ ...EMPTY, gates: 1 }), []);
  });
});

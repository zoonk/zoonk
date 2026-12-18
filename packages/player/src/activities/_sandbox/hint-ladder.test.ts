import { describe, expect, it } from "vitest";
import { initialHints, nextHints } from "./hint-ladder";

const hinted = { focus: null, status: "hinted", text: "Read the input." } as const;
const failed = { status: "failed" } as const;

describe(nextHints, () => {
  it("keeps only seen hints for the next request when an edit beats the reply", () => {
    const first = nextHints({ result: hinted, stale: false, state: initialHints });

    const stale = nextHints({
      result: { ...hinted, text: "Too late." },
      stale: true,
      state: first,
    });

    expect(stale).toMatchObject({ hint: null, previous: hinted.text, solution: true });
  });

  it("allows a retry after a failure, ignoring duplicates and resetting after a success", () => {
    const once = nextHints({ result: failed, stale: false, state: initialHints });

    expect(once).toMatchObject({ solution: false, written: 0 });

    const duplicate = nextHints({ result: { status: "alreadyAsked" }, stale: false, state: once });

    expect(nextHints({ result: failed, stale: false, state: duplicate }).solution).toBe(true);

    const success = nextHints({ result: hinted, stale: false, state: once });

    expect(nextHints({ result: failed, stale: false, state: success })).toMatchObject({
      solution: false,
      written: 1,
    });
  });
});

import { describe, expect, it } from "vitest";
import { withoutPayload } from "./error";

describe(withoutPayload, () => {
  it("keeps a refused query's code and frames, never the values its message and stack quote", () => {
    const said = "words a learner said";

    const refused = Object.assign(
      new Error(`Failed query: insert into grades\nparams: ${said}`, {
        cause: Object.assign(new Error("duplicate key"), { code: "23505" }),
      }),
      { name: "DrizzleQueryError", params: [said] },
    );

    const copy = withoutPayload(refused);

    expect(copy.message).toBe("Failed query 23505");
    expect(copy.stack).toMatch(/^\s+at /mu);
    expect([copy.message, copy.stack, JSON.stringify(copy)].join("\n")).not.toContain(said);
    expect(copy.cause).toBeUndefined();
  });
});

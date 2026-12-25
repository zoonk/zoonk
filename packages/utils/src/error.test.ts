import { inspect } from "node:util";
import { describe, expect, it } from "vitest";
import { withoutPayload } from "./error";

const PRIVATE = "she said she might leave";

describe(withoutPayload, () => {
  it("keeps no value a refused query quotes, and says which refusal it was", () => {
    const refused = Object.assign(
      new Error(`Failed query: insert into "practice_lines"\nparams: ${PRIVATE}`),
      {
        cause: Object.assign(new Error(`Key (words)=(${PRIVATE})`), { code: "23505" }),
        name: "DrizzleQueryError",
        params: [PRIVATE],
      },
    );

    const logged = inspect(withoutPayload(refused));

    expect(logged).not.toContain(PRIVATE);
    expect(logged).toContain("Failed query 23505");
    expect(logged).toContain("error.test.ts");
  });

  it("keeps nothing of what a model was asked", () => {
    const failed = Object.assign(new Error(`Bad request: ${PRIVATE}`), {
      name: "AI_APICallError",
      requestBodyValues: { input: PRIVATE },
      statusCode: 400,
    });

    const logged = inspect(withoutPayload(failed));

    expect(logged).not.toContain(PRIVATE);
    expect(logged).toContain("status 400");
  });
});

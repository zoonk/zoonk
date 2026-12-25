import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { describe, expect, it } from "vitest";
import { signInStaff, staffRequest } from "../_test-utils/requests";
import { POST as seed } from "./route";

const structure = {
  branches: [{ drawing: "a ruler", explanation: "Small.", points: [], title: "Size" }],
  centralIdea: "Atoms are small.",
  comparison: null,
  summary: "Atoms are small.",
  title: "How small is an atom?",
};

function call(body: object) {
  return seed(staffRequest({ body, path: "/staff/mind-map-examples" }));
}

function exampleWith(path: string) {
  return { key: "atom", language: "en", picture: { height: 1024, path, width: 1024 }, structure };
}

describe("staff mind map examples", () => {
  it("asks a read login to log in again before applying, and refuses a picture off Main", async () => {
    await signInStaff({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    const refused = await call({
      apply: true,
      maps: [exampleWith("/marketing/mind-maps/en-atom.webp")],
    });

    expect(refused.status).toBe(403);

    await expect(refused.json()).resolves.toMatchObject({ error: { code: "SCOPE_REQUIRED" } });

    await expect(
      call({ maps: [exampleWith("//example.com/en-atom.webp")] }),
    ).resolves.toMatchObject({ status: 400 });
  });
});

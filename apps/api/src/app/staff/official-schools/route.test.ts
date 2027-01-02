import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { db } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { signInStaff, staffRequest } from "../_test-utils/requests";
import { POST as loadSchools } from "./route";

const line = {
  email: null,
  isPublic: true,
  name: "Alder School",
  number: "route-1",
  phone: null,
  place: "GB-ENG",
  searchName: "alder school alder",
  stages: ["1"],
  town: "Alder",
};

function call(body: object) {
  return loadSchools(
    staffRequest({ body: { list: "gias", ...body }, path: "/staff/official-schools" }),
  );
}

function countSaved() {
  return db.query.officialSchools.findMany({
    columns: { id: true },
    where: { authority: "GIAS", number: line.number },
  });
}

describe("staff official schools", () => {
  it("lets a read login compare a file, and asks it to log in again before writing or removing", async () => {
    await signInStaff({ scopes: [STAFF_READ_SCOPE] });

    const { startedAt } = await call({ step: "start" }).then((response) => response.json());
    const compared = await call({ apply: false, lines: [line], startedAt, step: "keep" });

    await expect(compared.json()).resolves.toStrictEqual({ added: 1, changed: 0, same: 0 });

    const refused = await Promise.all([
      call({ apply: true, lines: [line], startedAt, step: "keep" }),
      call({ startedAt, step: "finish", total: 1 }),
    ]);

    expect(refused.map(({ status }) => status)).toStrictEqual([403, 403]);
    await expect(countSaved()).resolves.toHaveLength(0);
  });

  it("saves a part with the repair scope, and says why an incomplete list removes nothing", async () => {
    await signInStaff({ scopes: [STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE] });

    const { startedAt } = await call({ step: "start" }).then((response) => response.json());
    const saved = await call({ apply: true, lines: [line], startedAt, step: "keep" });

    expect(saved.status).toBe(200);
    await expect(countSaved()).resolves.toHaveLength(1);

    const unfinished = await call({ startedAt, step: "finish", total: 2 });

    expect(unfinished.status).toBe(400);

    await expect(unfinished.json()).resolves.toMatchObject({
      error: { message: expect.stringContaining("No school was removed") },
    });
  });
});

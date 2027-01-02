import { randomUUID } from "node:crypto";
import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { cliTokenFixture } from "../../../../../packages/auth/src/_test-utils/cli-tokens";
import { signInStaff, staffRequest } from "./_test-utils/requests";
import { sendStaffAuthorization } from "./_test-utils/staff-authorization";
import { POST as loadCurricula } from "./curricula/route";
import { POST as repairDuplicateExam } from "./duplicate-exam-repair/route";
import { POST as repairExamReading } from "./exam-reading-repair/route";
import { POST as keepLawCourses } from "./law-courses/route";
import { POST as seedMindMapExamples } from "./mind-map-examples/route";
import { GET as getModels } from "./models/route";
import { POST as loadSchools } from "./official-schools/route";
import { POST as countRecords } from "./records/count/route";
import { POST as getRecord } from "./records/get/route";
import { POST as groupRecords } from "./records/groups/route";
import { POST as listRecords } from "./records/list/route";
import { POST as previewSampleOpenings } from "./sample-openings/route";
import { POST as writeSchoolContent } from "./school-content/route";
import { POST as findUser } from "./users/find/route";
import { POST as searchUsers } from "./users/search/route";

const exampleMap = {
  key: "atom",
  language: "en",
  picture: { height: 1024, path: "/marketing/mind-maps/en-atom.webp", width: 1024 },
  structure: {
    branches: [{ drawing: "a ruler", explanation: "Small.", points: [], title: "Size" }],
    centralIdea: "Atoms are small.",
    comparison: null,
    summary: "Atoms are small.",
    title: `Example ${randomUUID()}`,
  },
};

const routes: { call: () => Promise<Response>; path: string; scopes?: string[] }[] = [
  { call: () => getModels(), path: "/staff/models" },
  {
    call: () =>
      repairDuplicateExam(
        staffRequest({
          body: { copyId: randomUUID(), keptId: randomUUID() },
          path: "/staff/duplicate-exam-repair",
        }),
      ),
    path: "/staff/duplicate-exam-repair",
  },
  {
    call: () =>
      repairExamReading(
        staffRequest({
          body: { examBlueprintId: randomUUID() },
          path: "/staff/exam-reading-repair",
        }),
      ),
    path: "/staff/exam-reading-repair",
  },
  {
    call: () => keepLawCourses(),
    path: "/staff/law-courses",
    scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE],
  },
  {
    call: () =>
      seedMindMapExamples(
        staffRequest({ body: { maps: [exampleMap] }, path: "/staff/mind-map-examples" }),
      ),
    path: "/staff/mind-map-examples",
  },
  {
    call: () => loadCurricula(staffRequest({ body: { source: "bncc" }, path: "/staff/curricula" })),
    path: "/staff/curricula",
  },
  {
    call: () =>
      loadSchools(
        staffRequest({ body: { list: "gias", step: "start" }, path: "/staff/official-schools" }),
      ),
    path: "/staff/official-schools",
  },
  {
    call: () =>
      writeSchoolContent(
        staffRequest({
          body: { curriculum: "bncc-2018", grade: "6", subject: "math" },
          path: "/staff/school-content",
        }),
      ),
    path: "/staff/school-content",
  },
  {
    call: () => previewSampleOpenings(staffRequest({ body: {}, path: "/staff/sample-openings" })),
    path: "/staff/sample-openings",
  },
  {
    call: () =>
      getRecord(
        staffRequest({ body: { id: randomUUID(), model: "User" }, path: "/staff/records/get" }),
      ),
    path: "/staff/records/get",
  },
  {
    call: () => listRecords(staffRequest({ body: { model: "User" }, path: "/staff/records/list" })),
    path: "/staff/records/list",
  },
  {
    call: () =>
      countRecords(staffRequest({ body: { model: "User" }, path: "/staff/records/count" })),
    path: "/staff/records/count",
  },
  {
    call: () =>
      groupRecords(
        staffRequest({ body: { by: "role", model: "User" }, path: "/staff/records/groups" }),
      ),
    path: "/staff/records/groups",
  },
  {
    call: () =>
      findUser(staffRequest({ body: { query: "nobody@example.test" }, path: "/staff/users/find" })),
    path: "/staff/users/find",
  },
  {
    call: () =>
      searchUsers(
        staffRequest({ body: { query: "nobody@example.test" }, path: "/staff/users/search" }),
      ),
    path: "/staff/users/search",
  },
];

describe("staff route authorization", () => {
  it.each(routes)("$path refuses missing tokens and non-admin CLI logins", async ({ call }) => {
    sendStaffAuthorization();
    const missing = await call();

    expect(missing.status).toBe(401);

    const learner = await userFixture();
    const { accessToken } = await cliTokenFixture({ user: learner });
    sendStaffAuthorization(`Bearer ${accessToken}`);
    const forbidden = await call();

    expect(forbidden.status).toBe(403);

    await expect(forbidden.json()).resolves.toMatchObject({ error: { code: "FORBIDDEN" } });
  });

  it.each(routes)("$path rechecks the role on the next call", async ({ call, scopes }) => {
    const { user } = await signInStaff({ scopes });
    const before = await call();

    expect([200, 404]).toContain(before.status);

    await db.update(tables.users).set({ role: "user" }).where(eq(tables.users.id, user.id));
    const after = await call();

    expect(after.status).toBe(403);
  });
});

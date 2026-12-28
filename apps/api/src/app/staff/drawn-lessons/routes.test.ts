import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { signInStaff, staffRequest } from "../_test-utils/requests";
import { sendStaffAuthorization } from "../_test-utils/staff-authorization";
import { POST as markGood } from "./[lessonId]/good/route";
import { GET as getLesson } from "./[lessonId]/route";
import { POST as checkLesson } from "./check/route";
import { GET as listLessons } from "./route";

const PATH = "/staff/drawn-lessons";

function list(query = "") {
  return listLessons(new NextRequest(`http://localhost${PATH}${query}`));
}

function callAll(lessonId: string) {
  const context = { params: Promise.resolve({ lessonId }) };
  const body = { lessonId, parts: null, program: "tool({})", words: {} };

  return {
    check: () => checkLesson(staffRequest({ body, path: `${PATH}/check` })),
    get: () => getLesson(new Request(`http://localhost${PATH}/${lessonId}`), context),
    good: () => markGood(staffRequest({ body: {}, path: `${PATH}/${lessonId}/good` }), context),
    list: () => list(),
  };
}

async function statusesOf(calls: ReturnType<typeof callAll>) {
  const entries = Object.entries(calls).map(
    async ([name, call]) => [name, (await call()).status] as const,
  );

  return Object.fromEntries(await Promise.all(entries));
}

describe("/staff/drawn-lessons", () => {
  it("answers nobody without a staff login, and lets a reading login change nothing", async () => {
    const lesson = await libraryLessonFixture({ contentStatus: "completed" });
    const calls = callAll(lesson.id);

    sendStaffAuthorization();

    await expect(statusesOf(calls)).resolves.toStrictEqual({
      check: 401,
      get: 401,
      good: 401,
      list: 401,
    });

    await signInStaff({ scopes: [STAFF_READ_SCOPE] });

    await expect(statusesOf(calls)).resolves.toStrictEqual({
      check: 403,
      get: 404,
      good: 403,
      list: 200,
    });

    await signInStaff({ scopes: [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE] });

    await expect(statusesOf(calls)).resolves.toStrictEqual({
      check: 404,
      get: 404,
      good: 404,
      list: 200,
    });
  });

  it("says what's wrong with a limit", async () => {
    await signInStaff();

    await expect(list("?limit=5000")).resolves.toHaveProperty("status", 400);
  });
});

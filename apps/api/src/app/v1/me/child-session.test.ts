import { randomUUID } from "node:crypto";
import { auth } from "@zoonk/auth";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { getLearnerSession, getMemberSession, getSession } from "@zoonk/core/users/get-session";
import { db, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getSchoolCaller } from "../../../../../../packages/core/src/schools/access/who";
import {
  seededId,
  seededPersonId,
} from "../../../../../../packages/core/src/schools/seed/seeded-ids";
import { writeSchool } from "../../../../../../packages/core/src/schools/seed/write-school";
import {
  SCHOOL_SESSION_COOKIE,
  SCHOOL_SESSION_HEADER,
  digestToken,
} from "../../../../../../packages/core/src/schools/sessions/school-session-token";
import { getAdminAccess } from "../../../../../../packages/core/src/users/get-admin-access";
import { GET as getStaffMe } from "../../staff/me/route";
import { POST as changeAuth, GET as readAuth } from "../auth/[...all]/route";
import { GET as getToday } from "../today/route";
import { GET as getMe } from "./route";

const SIGNED_OUT = 401;
const CHILD = ["Ava", "Moss"] as const;

/** Every way a request can carry who it's from, each with the child's own token in it. */
const WAYS: [string, (token: string) => Record<string, string>][] = [
  ["its own cookie", (token) => ({ cookie: `${SCHOOL_SESSION_COOKIE}=${token}` })],
  ["its own header", (token) => ({ [SCHOOL_SESSION_HEADER]: token })],
  ["a bearer", (token) => ({ authorization: `Bearer ${token}` })],
  [
    "an account's cookie",
    (token) => ({
      cookie: `better-auth.session_token=${token}; __Secure-better-auth.session_token=${token}`,
    }),
  ],
  ["a company site's cookie", (token) => ({ cookie: `${SITE_COOKIE}=${token}` })],
];

function askAuth({
  carried,
  method,
  path,
}: {
  carried: Record<string, string>;
  method: string;
  path: string;
}) {
  return new NextRequest(`http://localhost:9002/v1/auth/${path}`, {
    body: method === "POST" ? "{}" : undefined,
    headers: { ...carried, "content-type": "application/json", origin: "http://localhost:9002" },
    method,
  });
}

describe("a child's school session", () => {
  const token = `child-${randomUUID()}`;

  beforeAll(async () => {
    const key = randomUUID();

    await writeSchool({
      classes: [{ grade: "6", name: "6A", students: [CHILD], subjects: ["math"] }],
      confirmed: true,
      key,
      name: "Riverside Middle School",
      place: "US-TX",
      staff: [
        { name: ["Paula", "Nadar"], role: "principal" },
        { name: ["Carl", "Yoon"], role: "counselor" },
      ],
      timeZone: "America/Chicago",
      year: 2026,
    });

    await db
      .insert(tables.schoolSessions)
      .values({
        endsAt: new Date("2099-01-01"),
        kind: "student",
        personId: seededPersonId(key, CHILD),
        schoolId: seededId(key, "school"),
        tokenDigest: digestToken(token),
      });
  });

  it("is one the school knows, or nothing below would prove a thing", async () => {
    vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));

    await expect(getSchoolCaller()).resolves.toMatchObject({ kind: "student" });
  });

  it.each(WAYS)(
    "as %s is nobody on zoonk.com, in Admin or on a company's site",
    async (_, carry) => {
      vi.mocked(headers).mockResolvedValue(new Headers({ host: "www.zoonk.com", ...carry(token) }));

      await expect(getSession()).resolves.toBeNull();
      await expect(getLearnerSession()).resolves.toBeNull();
      await expect(getAdminAccess()).resolves.toBe("unauthorized");

      vi.mocked(headers).mockResolvedValue(
        new Headers({ host: "school.zoonk.app", ...carry(token) }),
      );

      await expect(getLearnerSession()).resolves.toBeNull();
      await expect(getMemberSession()).resolves.toBeNull();
    },
  );

  it.each(WAYS)("as %s opens none of the API's account addresses", async (_, carry) => {
    vi.mocked(headers).mockResolvedValue(new Headers(carry(token)));

    const responses = await Promise.all([
      getMe(),
      getToday(new NextRequest("http://localhost:9002/v1/today")),
      getStaffMe(),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([
      SIGNED_OUT,
      SIGNED_OUT,
      SIGNED_OUT,
    ]);
  });

  it.each(WAYS)("as %s opens none of Better Auth's own", async (_, carry) => {
    const ask = (path: string, method = "GET") => askAuth({ carried: carry(token), method, path });
    const session = await readAuth(ask("get-session"));

    await expect(session.text()).resolves.toMatch(/^(?:null)?$/u);

    const responses = await Promise.all([
      readAuth(ask("list-sessions")),
      readAuth(ask("list-accounts")),
      changeAuth(ask("update-user", "POST")),
      readAuth(ask("one-time-token/generate")),
    ]);

    expect(responses.every(({ ok }) => !ok)).toBe(true);
  });

  it("is no AI tool's token either, for our staff or for a company", async () => {
    await expect(auth.api.verifyCliAccessToken({ body: { token } })).resolves.toBeNull();
    await expect(auth.api.verifyBrandAccessToken({ body: { token } })).resolves.toBeNull();
  });
});

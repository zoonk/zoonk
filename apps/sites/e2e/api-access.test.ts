import { randomUUID } from "node:crypto";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { prisma } from "@zoonk/db";
import { isLearnerOperation } from "../src/lib/learner-api";
import { callAll, describeCalls } from "./call-api";
import { type Ids, type Operation, getPathNames, operations } from "./operations";
import { listGoalIds, listTaughtIds, personaAccount } from "./persona-account";
import { expect, test } from "./test";

const REFUSED = 400;
const SERVER_FAILURE = 500;

/** The operation's address names something of the learner's, not only the shared catalog's. */
function namesLearnerRow({ ids, operation }: { ids: Ids; operation: Operation }) {
  return getPathNames(operation).some((name) => ids[name]?.length);
}

function readLearnerRows(goalId: string) {
  return prisma.goal.findUniqueOrThrow({
    include: {
      languageConversations: { orderBy: { id: "asc" } },
      mockExams: { include: { answers: { orderBy: { id: "asc" } } }, orderBy: { id: "asc" } },
      plan: { include: { items: { orderBy: { id: "asc" } } } },
      studySessions: { include: { blocks: { orderBy: { id: "asc" } } }, orderBy: { id: "asc" } },
      tutorQuestions: { orderBy: { id: "asc" } },
    },
    where: { id: goalId },
  });
}

const LEARNERS = [
  { persona: "exam", state: "mock-answered" },
  { persona: "language", state: "call-result" },
] as const;

for (const { persona, state } of LEARNERS) {
  test(`no operation opens or changes a ${persona} goal from outside the company`, async ({
    baseURL,
    request,
  }) => {
    // Thousands of calls: every operation, on both of a company's addresses.
    test.slow();

    const account = await personaAccount({ persona, state });
    const { custom, goalId, subdomain } = account;
    const [ids, taught] = await Promise.all([listGoalIds(goalId), listTaughtIds(goalId)]);
    const before = await readLearnerRows(goalId);
    const origin = baseURL ?? "";

    const hosts = [
      { cookie: account.cookies, host: subdomain },
      { cookie: `${SITE_COOKIE}=${custom.token}`, host: custom.host },
    ];

    const named = operations.filter((operation) => namesLearnerRow({ ids, operation }));
    const lists = operations.filter((item) => item.method === "get" && !named.includes(item));

    expect(named.length).toBeGreaterThan(0);

    for (const { cookie, host } of hosts) {
      const headers = { cookie, host, origin: `http://${host}` };

      // oxlint-disable-next-line eslint/no-await-in-loop -- One host at a time, so a write shows which one let it in.
      const [opened, listed] = await Promise.all([
        callAll({ headers, ids: { ...taught, ...ids }, operations: named, origin, request }),
        callAll({ headers, ids: {}, operations: lists, origin, request }),
      ]);

      expect(
        describeCalls(opened.filter(({ status }) => status < REFUSED || status >= SERVER_FAILURE)),
      ).toStrictEqual([]);

      // Signed in there, so what it refuses is the goal and not the person.
      expect(describeCalls(listed.filter((call) => call.address === "/me/summary"))).toStrictEqual([
        expect.stringContaining("-> 200"),
      ]);

      const outside = Object.values(ids).flat();

      expect(
        describeCalls(
          listed.filter(
            ({ status, text }) =>
              status >= SERVER_FAILURE || outside.some((id) => text.includes(id)),
          ),
        ),
      ).toStrictEqual([]);
    }

    expect(await readLearnerRows(goalId)).toStrictEqual(before);
  });

  test(`a site answers about a company's own ${persona} goal as Zoonk does`, async ({
    baseURL,
    request,
  }) => {
    const account = await personaAccount({ onSite: true, persona, state });
    const { goalId } = account;
    const [made, taught] = await Promise.all([listGoalIds(goalId), listTaughtIds(goalId)]);
    const ids = { ...taught, ...made };

    const offered = operations.filter(
      (operation) =>
        operation.method === "get" &&
        isLearnerOperation(
          `/v1${operation.path.replaceAll(/\{\w+\}/gu, () => randomUUID())}`,
          operation.method.toUpperCase(),
        ) &&
        getPathNames(operation).every((name) => ids[name]?.length),
    );

    const read = (origin: string, host: string) =>
      callAll({
        headers: { cookie: account.cookies, host },
        ids,
        operations: offered,
        origin,
        request,
      });

    const api = process.env.E2E_API_URL ?? "";

    const [zoonk, site] = await Promise.all([
      read(api, new URL(api).host),
      read(baseURL ?? "", account.subdomain),
    ]);

    const answered = zoonk.filter(({ status }) => status < REFUSED).map((call) => call.address);
    const refused = site.filter(({ status }) => status >= REFUSED);

    expect(answered.length).toBeGreaterThan(0);

    expect(describeCalls(refused.filter((call) => answered.includes(call.address)))).toStrictEqual(
      [],
    );
  });
}

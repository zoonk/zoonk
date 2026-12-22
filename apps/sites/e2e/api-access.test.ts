import { randomUUID } from "node:crypto";
import { type APIRequestContext } from "@playwright/test";
import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { prisma } from "@zoonk/db";
import { isLearnerOperation } from "../src/lib/learner-api";
import {
  type Ids,
  type Operation,
  getPathNames,
  listAddresses,
  operations,
  toBody,
} from "./operations";
import {
  addStudyElsewhere,
  forgetElsewhere,
  listGoalIds,
  listTaughtIds,
  openCompany,
  personaAccount,
} from "./persona-account";
import { expect, test } from "./test";

const REFUSED = 400;
const SERVER_FAILURE = 500;
const AT_ONCE = 8;

type Call = { address: string; operation: Operation; status: number; text: string };

async function callAll({
  headers,
  ids,
  operations: asked,
  origin,
  request,
}: {
  headers: Record<string, string>;
  ids: Ids;
  operations: Operation[];
  origin: string;
  request: APIRequestContext;
}): Promise<Call[]> {
  const calls = asked.flatMap((operation) =>
    listAddresses({ ids, operation }).map((address) => ({ address, operation })),
  );

  const answers: Call[] = [];
  const waiting = calls.values();

  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (const { address, operation } of waiting) {
        const { body, method } = operation;

        // oxlint-disable-next-line eslint/no-await-in-loop -- Each worker takes the next call once its own is answered.
        const response = await request.fetch(`${origin}/v1${address}`, {
          data: body && toBody({ ids, schema: body }),
          headers,
          maxRedirects: 0,
          method: method.toUpperCase(),
        });

        // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
        const text = await response.text();
        answers.push({ address, operation, status: response.status(), text });
      }
    }),
  );

  return answers;
}

function describeCalls(calls: Call[]) {
  return calls.map(
    ({ address, operation, status, text }) =>
      `${operation.method} ${address} -> ${status} ${text.slice(0, 200)}`,
  );
}

/** The reads a company's site may ask for with nothing but these ids. */
function listSiteReads(ids: Ids) {
  return operations.filter(
    (operation) =>
      operation.method === "get" &&
      isLearnerOperation(
        `/v1${operation.path.replaceAll(/\{\w+\}/gu, () => randomUUID())}`,
        operation.method.toUpperCase(),
      ) &&
      getPathNames(operation).every((name) => ids[name]?.length),
  );
}

const UUID = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/gu;
/** When something happened, which differs between two people made one after the other. */
const INSTANT = /"\d{4}-\d{2}-\d{2}T[\d:.]+Z"|\b1\d{12}\b/gu;

/** Lists in one order: a lesson mixes its choices differently for each person. */
function inOneOrder(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value
      .map((item) => inOneOrder(item))
      .toSorted((one, other) => JSON.stringify(one).localeCompare(JSON.stringify(other)));
  }

  return value && typeof value === "object"
    ? Object.fromEntries(
        Object.entries(value).map(([name, held]): [string, unknown] => [name, inOneOrder(held)]),
      )
    : value;
}

/** Two people's answers with what only names one of them left out, so any other difference shows. */
function toComparable(people: { calls: Call[]; email: string }[]) {
  const [known, others] = people.map(
    ({ calls }) => new Set(calls.flatMap(({ text }) => text.match(UUID) ?? [])),
  );

  return people.map(({ calls, email }) => {
    const blank = (text: string) =>
      text
        .replaceAll(email, "email")
        .replaceAll(UUID, (id) => (known?.has(id) && others?.has(id) ? id : "id"))
        .replaceAll(INSTANT, "0");

    return Object.fromEntries(
      calls.map(({ address, status, text }): [string, unknown] => [
        blank(address),
        { answer: inOneOrder(JSON.parse(blank(text))), status },
      ]),
    );
  });
}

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

    const offered = listSiteReads(ids);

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

  test(`a site answers someone with a ${persona} goal elsewhere as it does someone without`, async ({
    baseURL,
    request,
  }) => {
    const at = await openCompany();
    const studiesElsewhere = await personaAccount({ at, persona, state });
    const onlyHere = await personaAccount({ at, persona, state });

    await Promise.all([
      addStudyElsewhere({ ...studiesElsewhere, company: at }),
      forgetElsewhere({ goalId: onlyHere.siteGoalId, userId: onlyHere.userId }),
    ]);

    const [taughtHere, taughtElsewhere] = await Promise.all([
      listTaughtIds(onlyHere.siteGoalId),
      listTaughtIds(studiesElsewhere.goalId),
    ]);

    // The company's own lessons, and the catalog's that the person studied on Zoonk.
    const taught = Object.fromEntries(
      Object.entries(taughtHere).map(([name, held]): [string, string[]] => [
        name,
        [...held, ...(taughtElsewhere[name] ?? [])],
      ]),
    );

    const people = await Promise.all(
      [studiesElsewhere, onlyHere].map(async ({ custom, email, siteGoalId }) => {
        const { goalId = [], planId = [] } = await listGoalIds(siteGoalId);
        const ids = { ...taught, courseId: [at.answer.course.id], goalId, planId };

        const calls = await callAll({
          headers: { cookie: `${SITE_COOKIE}=${custom.token}`, host: custom.host },
          ids,
          operations: listSiteReads(ids),
          origin: baseURL ?? "",
          request,
        });

        return { calls, email };
      }),
    );

    const [withStudyElsewhere, without] = toComparable(people);

    expect(without).toMatchObject({ "/me/summary": { status: 200 } });
    expect(withStudyElsewhere).toStrictEqual(without);
  });
}

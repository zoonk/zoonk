import { SITE_COOKIE } from "@zoonk/core/brands/sites/request";
import { type Call, callAll, describeCalls } from "./call-api";
import { type Ids, type Operation, getPathNames, operations } from "./operations";
import { siteAccount, siteToken } from "./site-account";
import { fillRoute, siteRoutes } from "./site-routes";
import { PLANTED, teamCourse } from "./team-course";
import { expect, test } from "./test";

const REFUSED = 400;

const reads = operations.filter((operation) => operation.method === "get");

/** Searching for the word comes back in the answer's own address, so it's asked for in lowercase. */
const SEARCHED: Ids = { query: [PLANTED.toLowerCase()] };

/** What an operation says, whichever thing it's asked about. */
function toAnswer({ operation, status, text }: Call) {
  return `${operation.method} ${operation.path} ${status} ${status < REFUSED ? text : ""}`;
}

function names(ids: Ids) {
  return (operation: Operation) => getPathNames(operation).some((name) => ids[name]?.length);
}

test("a company's own customer reads nothing its team keeps to itself", async ({
  baseURL,
  request,
}) => {
  // Every operation and page, as a teammate, a customer at each address and a visitor.
  test.slow();

  const account = await siteAccount();
  const { ids: taught, ...member } = await teamCourse(account.site.organizationId);
  const ids = { ...taught, ...SEARCHED };
  const site = baseURL ?? "";
  const api = process.env.E2E_API_URL ?? "";

  const teammate = { cookie: member.cookies, host: account.subdomain, origin: site };

  const customers = [
    { cookie: account.cookies, host: account.subdomain, origin: site },
    {
      cookie: `${SITE_COOKIE}=${await siteToken(account)}`,
      host: account.site.hostname,
      origin: site,
    },
    { cookie: account.cookies, host: new URL(api).host, origin: api },
    { cookie: "", host: account.subdomain, origin: site },
  ];

  const pages = siteRoutes.map((route) =>
    fillRoute(
      route,
      Object.fromEntries(Object.entries(ids).map(([name, [first]]) => [name, first])),
    ),
  );

  const findPages = async ({ cookie, host }: { cookie: string; host: string }) => {
    const found: string[] = [];

    for (const page of pages) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- One page after another.
      const response = await request.get(`${site}/${page}`, {
        headers: { cookie, host },
        maxRedirects: 0,
      });

      // oxlint-disable-next-line eslint/no-await-in-loop -- As above.
      const html = await response.text();

      if (html.includes(PLANTED)) {
        found.push(page);
      }
    }

    return found;
  };

  const readAll = async ({ cookie, host, origin }: (typeof customers)[number]) => {
    const headers = { cookie, host, origin: `http://${host}` };

    // A list that's asked about one goal or lesson leaves out the rest, so each is read whole too.
    const answers = await Promise.all(
      [ids, SEARCHED].map((asked) =>
        callAll({ headers, ids: asked, operations: reads, origin, request }),
      ),
    );

    return answers.flat();
  };

  // The teammate goes first: what they read is then in every cache the others are answered from.
  const [shown, shownPages] = [await readAll(teammate), await findPages(teammate)];

  expect(shown.filter(({ text }) => text.includes(PLANTED)).length).toBeGreaterThan(0);
  expect(shownPages.length).toBeGreaterThan(0);

  for (const customer of customers) {
    const { cookie, host, origin } = customer;

    const headers = { cookie, host, origin: `http://${host}` };
    const named = { headers, operations: operations.filter(names(taught)), origin, request };

    // oxlint-disable-next-line eslint/no-await-in-loop -- One person at a time, so a leak names who saw it.
    const [read, opened, missing, seen] = await Promise.all([
      readAll(customer),
      callAll({ ...named, ids: taught }),
      callAll({ ...named, ids: {} }),
      origin === site ? findPages(customer) : [],
    ]);

    expect(
      describeCalls([...read, ...opened].filter(({ text }) => text.includes(PLANTED))),
    ).toStrictEqual([]);

    // Each answers as if it didn't exist, so nobody learns that it does.
    const unknown = new Set(missing.map((call) => toAnswer(call)));

    expect(describeCalls(opened.filter((call) => !unknown.has(toAnswer(call))))).toStrictEqual([]);

    expect(seen).toStrictEqual([]);
  }
});

import { type APIRequestContext } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { signInNewPerson } from "./account";
import { SIXTH_GRADE, makeSchool } from "./school";

/** More than any of them has here, so a page that links to a new address of its own every time still ends. */
const MOST_PAGES = 80;

const LINK = /<a\b[^>]*?\shref="(?<href>\/[^"#]*)"/gu;
const SCRIPT = /<script\b[^>]*>[\s\S]*?<\/script>/gu;
const ID = /[\da-f]{8}-[\da-f-]{27}/gu;
const DAY = /\d{4}-\d{2}-\d{2}/gu;

/** Two students' pages are one kind of page, and so are two days of a calendar. */
function toKind(href: string): string {
  const { pathname, searchParams } = new URL(href, "http://school");
  const path = pathname.replaceAll(ID, "id").replaceAll(DAY, "day");
  return [path, ...[...searchParams.keys()].toSorted()].join(" ");
}

/** Opens one of each kind of page somebody is offered, and says which aren't there for them, and who offered it. */
async function listDeadEnds(request: APIRequestContext) {
  const waiting = [{ from: "the menu", href: "/today" }];
  const kinds = new Set(waiting.map(({ href }) => toKind(href)));
  const dead: string[] = [];

  for (const { from, href } of waiting) {
    // oxlint-disable-next-line no-await-in-loop -- Each page says which come next.
    const answer = await request.get(href);
    // oxlint-disable-next-line no-await-in-loop -- The same page's words.
    const shown = (await answer.text()).replaceAll(SCRIPT, "");

    if (answer.status() >= 400 || shown.includes("Page not found")) {
      dead.push(`${href} from ${from}`);
    }

    for (const { groups } of shown.matchAll(LINK)) {
      const next = (groups?.href ?? "").replaceAll("&amp;", "&");
      const kind = toKind(next);

      if (!kinds.has(kind) && kinds.size < MOST_PAGES) {
        kinds.add(kind);
        waiting.push({ from: href, href: next });
      }
    }
  }

  return { dead, opened: kinds.size };
}

const PEOPLE = [
  { job: { role: "principal" }, name: ["Paula", "Reis"] },
  { job: { role: "office" }, name: ["Rita", "Nunes"] },
  { job: { role: "coordinator" }, name: ["Cora", "Bell"] },
  { job: { role: "counselor" }, name: ["Nadia", "Yoon"] },
  { job: { place: { inClass: "6A", subject: "math" }, role: "teacher" }, name: ["June", "Alder"] },
  { job: { place: { inClass: "6A" }, role: "substitute" }, name: ["Sam", "Ortiz"] },
] as const;

for (const { job, name } of PEOPLE) {
  // A new school has the most still to do, which is when one page sends people to another.
  test(`every page a ${job.role} is offered in a new school opens for them`, async ({
    baseURL,
    context,
  }) => {
    const { email } = await signInNewPerson({ baseURL, context, name: name.join(" ") });

    await makeSchool({
      classes: [SIXTH_GRADE],
      name: "Fernway School",
      staff: [{ ...job, email, name }],
    });

    const { dead, opened } = await listDeadEnds(context.request);

    expect(dead).toStrictEqual([]);
    expect(opened).toBeGreaterThan(5);
  });
}

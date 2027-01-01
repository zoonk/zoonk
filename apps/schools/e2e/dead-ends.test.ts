import { randomUUID } from "node:crypto";
import { type APIRequestContext } from "@playwright/test";
import { tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInNewPerson } from "./account";
import { SIXTH_GRADE, makeSchool } from "./school";
import { signInTeacher } from "./teacher";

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

const inClass = { inClass: "6A" };

const PEOPLE = [
  { is: "a principal", jobs: [{ role: "principal" }], name: ["Paula", "Reis"] },
  { is: "the office", jobs: [{ role: "office" }], name: ["Rita", "Nunes"] },
  { is: "a coordinator", jobs: [{ role: "coordinator" }], name: ["Cora", "Bell"] },
  { is: "a counselor", jobs: [{ role: "counselor" }], name: ["Nadia", "Yoon"] },
  {
    is: "a teacher of one subject",
    jobs: [{ place: { ...inClass, subject: "math" }, role: "teacher" }],
    name: ["June", "Alder"],
  },
  {
    // Sees every subject by one job, and teaches only the second one by the other.
    is: "a counselor who teaches art",
    jobs: [{ role: "counselor" }, { place: { ...inClass, subject: "art" }, role: "teacher" }],
    name: ["Olga", "Prado"],
  },
  { is: "a substitute", jobs: [{ place: inClass, role: "substitute" }], name: ["Sam", "Ortiz"] },
] as const;

for (const { is, jobs, name } of PEOPLE) {
  // A new school has the most still to do, which is when one page sends people to another.
  test(`every page ${is} is offered in a new school opens for them`, async ({
    baseURL,
    context,
  }) => {
    const { email } = await signInNewPerson({ baseURL, context, name: name.join(" ") });

    await makeSchool({
      classes: [{ ...SIXTH_GRADE, subjects: ["math", "art"] }],
      name: "Fernway School",
      staff: jobs.map((job) => ({ ...job, email, name })),
    });

    const { dead, opened } = await listDeadEnds(context.request);

    expect(dead).toStrictEqual([]);
    expect(opened).toBeGreaterThan(5);
  });
}

test("practice nobody has questions for opens what else a teacher can give those students", async ({
  baseURL,
  context,
  page,
}) => {
  const { classId, classSubjectId, enrollments, schoolId } = await signInTeacher({
    baseURL,
    context,
  });

  await asSchool(schoolId, async (client) => {
    await client.insert(tables.classSubjects).values({ classId, subjectKey: "science" });
  });

  const query = new URLSearchParams({
    day: "any",
    for: enrollments
      .slice(0, 2)
      .map(({ personId }) => personId)
      .join(","),
    skill: randomUUID(),
    subject: classSubjectId,
  });

  await page.goto(`/classes/${classId}/give?${query.toString()}`);
  await page.getByRole("link", { exact: true, name: "Science" }).click();
  await page.getByRole("link", { name: "Something to hand in" }).click();

  await expect(page.getByRole("button", { name: "Due any day" })).toBeVisible();

  await expect(page.getByRole("button", { name: "Student 1 and Student 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Give it to 2 students" })).toBeVisible();

  query.delete("skill");
  query.set("make", "file");
  query.set("for", `${enrollments[0]?.personId},${randomUUID()}`);
  await page.goto(`/classes/${classId}/give?${query.toString()}`);
  await page.getByRole("textbox", { name: "What should they do?" }).fill("Draw a map");

  await expect(page.getByRole("button", { name: "Who is it for?" })).toBeVisible();
  await expect(page.getByRole("button", { exact: true, name: "Give work" })).toBeDisabled();
});

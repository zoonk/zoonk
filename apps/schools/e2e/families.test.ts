import { type Page } from "@playwright/test";
import { eq, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { yearRulesSchema } from "../../../packages/core/src/schools/places/year-schema";
import {
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "../../../packages/core/src/schools/seed/seeded-ids";
import { signInNewPerson } from "./account";
import { setTypedCode, toLinkPath, writeFamilyMessage } from "./family";
import { makeSchool } from "./school";
import { openEveryDay, signInTeacher } from "./teacher";

const AVA = ["Ava", "Moss"] as const;
const MAYA = ["Maya", "Moss"] as const;

/** A class with a teacher, and a child whose mother hears from the school. */
async function makeFamily({ email, place }: { email?: string; place?: string } = {}) {
  const key = uniqueTag();

  const schoolId = await makeSchool({
    classes: [{ grade: "6", name: "6A", students: [AVA], subjects: ["math"] }],
    families: [
      {
        children: [{ maySee: true, name: AVA }],
        email,
        name: MAYA,
        phone: "+15035550142",
        relation: "mother",
      },
    ],
    key,
    name: "Riverbend School",
    ...(place && { place }),
    staff: [
      { name: ["Dana", "Cole"], role: "principal" },
      { name: ["Rita", "Alvarez"], role: "office" },
    ],
  });

  return { childId: seededPersonId(key, AVA), key, schoolId };
}

const askWhere = (page: Page) => page.getByRole("heading", { name: "Ava isn’t at school today." });

test("a mother says why her child is away from the message's link, and one forwarded opens nothing else", async ({
  baseURL,
  browser,
}) => {
  const { childId, schoolId } = await makeFamily();

  const [copy] = await writeFamilyMessage({
    asks: { kind: "absence", news: null },
    childId,
    schoolId,
    words: "",
  });

  if (!copy) {
    throw new Error("Nobody got the message");
  }

  const phone = await browser.newContext({ baseURL });
  const page = await phone.newPage();
  await page.goto(toLinkPath(copy));

  await expect(askWhere(page)).toBeVisible();
  // A preview or a history shows whose app it is, and no child.
  await expect(page).toHaveTitle(/^(?!.*Ava).*$/u);

  const readRow = () =>
    asSchool(schoolId, async (db) => {
      const { openedAt } = foundRow(
        await db.query.messageDeliveries.findFirst({ where: { id: copy.deliveryId } }),
      );

      const absence = foundRow(
        await db.query.absences.findFirst({ columns: { reason: true, state: true } }),
      );

      return { absence, openedAt };
    });

  // Fetched and drawn, as a phone's preview does, and nobody touched it.
  await expect(readRow()).resolves.toMatchObject({ openedAt: null });

  await page.getByRole("button", { name: "Sick" }).click();

  await expect(
    page.getByRole("status").filter({ hasText: "Thanks. The school knows." }),
  ).toBeVisible();

  await expect(readRow()).resolves.toMatchObject({
    absence: { reason: "sick", state: "explained" },
    openedAt: expect.any(Date),
  });

  // Whoever holds the link has that message, and has to prove more than that for the rest.
  await page.goto("/today");

  await expect(page.getByText("Ava")).toHaveCount(0);

  // Custody ends, and so does the link.
  await asSchool(schoolId, (db) =>
    db
      .update(tables.guardians)
      .set({ getsMessages: false, maySee: false })
      .where(eq(tables.guardians.childId, childId)),
  );

  await page.goto("about:blank");
  await page.goto(toLinkPath(copy));

  await expect(page.getByText("This message isn’t here anymore")).toBeVisible();
  await expect(page.getByText("Ava")).toHaveCount(0);

  // Whoever still has a child here gets in another way.
  await page.getByRole("link", { name: "Send me a code" }).click();

  await expect(
    page.getByRole("textbox", { name: "Which email does the school have" }),
  ).toBeVisible();

  await phone.close();
});

test("a mother with no message gets in with the email her school has, and nobody hears whether one is there", async ({
  baseURL,
  browser,
}) => {
  const email = `${uniqueTag()}@example.com`;
  await makeFamily({ email });

  const phone = await browser.newContext({ baseURL });
  const page = await phone.newPage();
  const address = page.getByRole("textbox", { name: "Which email does the school have" });
  const code = page.getByRole("textbox", { name: "Your code" });
  const send = page.getByRole("button", { name: "Send me a code" });

  await page.goto("/family");
  await address.fill(`nobody-${email}`);
  await send.click();

  await expect(page.getByText(`If your school has nobody-${email}`)).toBeVisible();

  await page.getByRole("button", { name: "Back" }).click();
  await address.fill(email);
  await send.click();

  await expect(page.getByText(`If your school has ${email}`)).toBeVisible();

  await setTypedCode({ code: "246810", email });
  await code.pressSequentially("111111");

  await expect(page.getByText("That code isn’t right. Try again.")).toBeVisible();

  // An old phone drops the page while she reads her mail.
  await page.reload();
  await code.pressSequentially("246810");

  await expect(page).toHaveURL(/\/today$/u);
  await expect(page.getByRole("heading", { exact: true, name: "Ava" })).toBeVisible();

  await phone.close();
});

test("a family's page shows their child, a question of the school's, and what they answered", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Maya Moss" });
  const { childId, key, schoolId } = await makeFamily({ email });

  await writeFamilyMessage({
    asks: { kind: "yesNo" },
    childId,
    schoolId,
    senderId: seededPersonId(key, ["Dana", "Cole"]),
    words: "May Ava come to the museum on Friday?",
  });

  expect(schoolId).toBe(seededId(key, "school"));

  await page.goto("/today");

  await expect(page.getByRole("heading", { exact: true, name: "Ava" })).toBeVisible();
  await expect(page.getByText("May Ava come to the museum on Friday?")).toBeVisible();

  await page.getByRole("button", { exact: true, name: "Yes" }).click();

  // What they said stays there, to be changed.
  await expect(page.getByText("You said: Yes")).toBeVisible();

  const { answer } = await asSchool(schoolId, (db) =>
    db.query.messageDeliveries.findFirst().then(foundRow),
  );

  expect(answer).toMatchObject({ choice: "yes" });
});

test("a message sent by mistake is taken back from the page that comes after it", async ({
  baseURL,
  context,
  page,
}) => {
  const schoolClass = await signInTeacher({ baseURL, context, students: 1 });
  const { personId } = foundRow(schoolClass.enrollments[0]);
  const { schoolId } = schoolClass;

  await asSchool(schoolId, async (db) => {
    const adult = await db
      .insert(tables.schoolPeople)
      .values({ givenName: "Maya", searchName: "maya" })
      .returning({ id: tables.schoolPeople.id })
      .then(foundRow);

    await db
      .insert(tables.guardians)
      .values({ adultId: adult.id, childId: personId, getsMessages: true, relation: "mother" });

    await db
      .insert(tables.contacts)
      .values({ address: `${uniqueTag()}@example.com`, channel: "email", personId: adult.id });
  });

  await page.goto(`/messages/new?class=${schoolClass.classId}`);
  await page.getByRole("textbox", { name: "Your message" }).fill("The trip is on Friday.");
  await page.getByRole("button", { name: "Send to 1 family" }).click();
  await page.getByRole("button", { name: "Undo" }).click();

  await expect(page).toHaveURL(/\/messages$/u);
  await expect(asSchool(schoolId, (db) => db.$count(tables.schoolMessages))).resolves.toBe(0);
});

test("a mother says ahead that her child won't come, sees which day the school heard, and takes it back", async ({
  baseURL,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Maya Moss" });
  const { childId, schoolId } = await makeFamily({ email });
  await openEveryDay(schoolId);
  const countDays = () => asSchool(schoolId, (db) => db.$count(tables.absences));

  await page.goto(`/children/${childId}`);
  await page.getByRole("link", { name: /is away or late$/u }).click();
  await page.getByRole("link", { name: "Sick" }).click();
  await page.getByRole("button", { name: "Tell the school" }).click();

  const undo = page.getByRole("main").getByRole("button", { name: "Undo" });

  await expect(undo).toBeVisible();
  await expect(countDays()).resolves.toBe(1);

  await undo.click();

  await expect(undo).toBeHidden();
  await expect(countDays()).resolves.toBe(0);
});

test("a mother is told her child's year is there, and reads how it ended only on the child's page", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Maya Moss" });
  const { childId, key, schoolId } = await makeFamily({ email, place: "US-TX" });
  const enrollmentId = seededEnrollmentId(key, AVA);
  const classId = seededClassId(key, "6A");
  const classSubjectId = seededSubjectId(key, { name: "6A", subject: "math" });
  const anHourAgo = new Date(Date.now() - MS_PER_HOUR);

  const shared = {
    classId,
    closedAt: anHourAgo,
    enrollmentId,
    familySeesAt: anHourAgo,
    studentSeesAt: anHourAgo,
  };

  await asSchool(schoolId, async (db) => {
    const { year } = foundRow(
      await db.query.schoolClasses.findFirst({ where: { id: classId }, with: { year: true } }),
    );

    await db
      .insert(tables.termResults)
      .values(
        yearRulesSchema
          .parse(year.rules)
          .terms.map(({ key: termKey }) => ({
            ...shared,
            calculated: { gradeKey: "6", parts: [], value: 50 },
            classSubjectId,
            termKey,
          })),
      );

    await db
      .insert(tables.termResults)
      .values({
        ...shared,
        calculated: { outcome: "failed", subjects: [{ key: "math", mark: 50, outcome: "failed" }] },
      });
  });

  // No teacher wrote a word about her, and the report is there all the same.
  const [quarter] = await writeFamilyMessage({
    asks: { enrollmentId, kind: "report", lines: [], termKey: "1" },
    childId,
    schoolId,
    words: "",
  });

  if (!quarter) {
    throw new Error("Nobody got the report");
  }

  const [copy] = await writeFamilyMessage({
    asks: { enrollmentId, isAgain: false, kind: "year", sharedAt: anHourAgo.toISOString() },
    childId,
    schoolId,
    words: "",
  });

  if (!copy) {
    throw new Error("Nobody got the message");
  }

  const title = "Ava’s result for the year is here";
  const result = page.getByText("Stays in the grade");

  // The link says that it's there, and the rest waits for a code.
  const phone = await browser.newContext({ baseURL });
  const linked = await phone.newPage();
  await linked.goto(toLinkPath(quarter));
  await linked.getByRole("button", { exact: true, name: "See it" }).click();

  await expect(linked.getByRole("button", { name: "Send me a code" })).toBeVisible();

  await linked.goto("about:blank");
  await linked.goto(toLinkPath(copy));

  await expect(linked.getByRole("heading", { name: title })).toBeVisible();
  await expect(linked.getByText("Stays in the grade")).toHaveCount(0);

  await linked.getByRole("button", { exact: true, name: "See it" }).click();

  await expect(linked.getByRole("button", { name: "Send me a code" })).toBeVisible();

  await phone.close();

  await page.goto(`/messages/${copy.deliveryId}`);

  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(result).toHaveCount(0);

  await page.getByRole("link", { exact: true, name: "See it" }).click();

  await expect(page.getByRole("heading", { name: "How Ava is doing" })).toBeVisible();
  await expect(result).toBeVisible();
  // Two marks of one subject, each under what it's of.
  await expect(page.getByRole("heading", { name: "Semester 2" })).toBeVisible();
});

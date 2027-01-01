import { type BrowserContext } from "@playwright/test";
import { db, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { signInNewPerson } from "./account";
import { signInTeacher } from "./teacher";

/** `schoolClassFixture`'s school. */
const TIME_ZONE = "America/Los_Angeles";

type Device = { baseURL: string | undefined; context: BrowserContext };

/** A principal of a school with one student, whose mother has a phone. */
async function openSchool(device: Device) {
  const { enrollments, schoolId } = await signInTeacher({
    ...device,
    isPrincipal: true,
    students: 1,
  });

  const { personId: childId } = foundRow(enrollments[0]);

  await asSchool(schoolId, async (client) => {
    const { id: adultId } = foundRow(
      await client
        .insert(tables.schoolPeople)
        .values({ givenName: "Maya", searchName: "maya" })
        .returning(),
    );

    await client
      .insert(tables.guardians)
      .values({ adultId, childId, getsMessages: true, relation: "mother" });

    await client
      .insert(tables.contacts)
      .values({ address: "+15035550142", channel: "text", personId: adultId });
  });

  return { childId, schoolId };
}

/** Somebody else who answers the school's phone, on their own computer. */
async function signInOffice({ schoolId, ...device }: Device & { schoolId: string }) {
  const { id: userId } = await signInNewPerson({ ...device, name: "Rita Alvarez" });

  const personId = await asSchool(schoolId, async (client) => {
    const { id } = foundRow(
      await client
        .insert(tables.schoolPeople)
        .values({ givenName: "Rita", searchName: "rita" })
        .returning(),
    );

    await client
      .insert(tables.schoolRoles)
      .values({ personId: id, reach: "school", role: "office" });

    return id;
  });

  await db.insert(tables.schoolLogins).values({ personId, schoolId, userId });
}

/** Away from a class, today or some days ago, with the address of the page about it. */
async function makeAbsence({
  childId,
  daysAgo = 0,
  schoolId,
  state,
}: {
  childId: string;
  daysAgo?: number;
  schoolId: string;
  state: "alarm" | "asked";
}): Promise<string> {
  const at = new Date(Date.now() - daysAgo * MS_PER_DAY);

  const step = { at: at.toISOString(), personId: null };

  const { id } = await asSchool(schoolId, (client) =>
    client
      .insert(tables.absences)
      .values({
        day: parseIsoDay(getIsoDay({ now: at, timeZone: TIME_ZONE })),
        personId: childId,
        state,
        story: [
          { ...step, step: "away" },
          ...(state === "alarm" ? [{ ...step, step: "alarm" }] : []),
        ],
      })
      .returning()
      .then(foundRow),
  );

  return `/absences/${id}?school=${schoolId}`;
}

const countAlarms = (schoolId: string) =>
  asSchool(schoolId, async (client) => {
    const absences = await client.query.absences.findMany({ where: { state: "alarm" } });
    return absences.length;
  });

test("two people look for one child: one calls, and an explanation typed before the alarm never ends it", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { childId, schoolId } = await openSchool({ baseURL, context });
  const path = await makeAbsence({ childId, schoolId, state: "asked" });

  const office = await browser.newContext({ baseURL });
  await signInOffice({ baseURL, context: office, schoolId });
  const other = await office.newPage();

  await page.goto(path);
  await page.getByRole("main").getByRole("link", { name: /^Maya/u }).click();

  await expect(page.getByText("You’re calling Maya")).toBeVisible();

  await other.goto(path);

  await expect(other.getByText("Grace is calling Maya")).toBeVisible();

  const words = "The bus didn’t come";
  await page.getByRole("button", { name: "Something else" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(words);

  await other.getByRole("button", { name: "They don’t know" }).click();

  await expect(
    other.getByRole("heading", { name: "Nobody knows where Student 1 is" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Done" }).click();

  const sheet = page.getByRole("dialog", { name: "Where is Student 1?" });

  await expect(sheet.getByRole("textbox")).toHaveValue(words);
  await expect(countAlarms(schoolId)).resolves.toBe(1);

  await sheet.getByRole("textbox").fill("At the bus stop with Maya");
  await sheet.getByRole("button", { name: "Student 1’s been found" }).click();

  await expect(page).toHaveURL(/\/today$/u);
  await expect(countAlarms(schoolId)).resolves.toBe(0);

  await office.close();
});

test("an alarm from yesterday ends once somebody says where the child was", async ({
  baseURL,
  context,
  page,
}) => {
  const { childId, schoolId } = await openSchool({ baseURL, context });
  await page.goto(await makeAbsence({ childId, daysAgo: 1, schoolId, state: "alarm" }));

  await page.getByRole("button", { name: "Student 1’s been found" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "At home" }).click();

  await expect(page).toHaveURL(/\/today$/u);
  await expect(countAlarms(schoolId)).resolves.toBe(0);
});

import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { asSchool } from "../../../packages/core/src/_test-utils/school-class";
import { seededId, seededPersonId } from "../../../packages/core/src/schools/seed/seeded-ids";
import { signInNewPerson } from "./account";
import { toLinkPath, writeFamilyMessage } from "./family";
import { makeSchool } from "./school";

const AVA = ["Ava", "Moss"] as const;
const MAYA = ["Maya", "Moss"] as const;

/** A class with a teacher, and a child whose mother hears from the school. */
async function makeFamily({ email }: { email?: string } = {}) {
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
    asks: { kind: "absence" },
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
      const { openedAt } = await db.messageDelivery.findUniqueOrThrow({
        where: { id: copy.deliveryId },
      });

      const absence = await db.absence.findFirstOrThrow({ select: { reason: true, state: true } });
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
    db.guardian.updateMany({ data: { getsMessages: false, maySee: false }, where: { childId } }),
  );

  await page.goto("about:blank");
  await page.goto(toLinkPath(copy));

  await expect(page.getByText("This message isn’t here anymore")).toBeVisible();
  await expect(page.getByText("Ava")).toHaveCount(0);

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

  await expect(page.getByText("May Ava come to the museum on Friday?")).toHaveCount(0);

  const { answer } = await asSchool(schoolId, (db) => db.messageDelivery.findFirstOrThrow());

  expect(answer).toMatchObject({ choice: "yes" });
});

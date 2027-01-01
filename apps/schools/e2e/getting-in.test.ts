import { type Browser, type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { seededClassId } from "../../../packages/core/src/schools/seed/seeded-ids";
import { signInNewPerson } from "./account";
import { makeSchool } from "./school";

const CLASSES = [
  {
    grade: "6",
    name: "6A",
    students: [
      ["Ava", "Moss"],
      ["Ben", "Ito"],
    ],
    subjects: ["math"],
  },
] as const;

const COUNSELOR = { name: ["Nadia", "Yoon"], role: "counselor" } as const;
const WRONG_TRIES = 5;

/** A new school's class: what its teacher writes on the board, and the pictures each child was shown. */
async function openKeys(page: Page, device: Omit<Parameters<typeof signInNewPerson>[0], "name">) {
  const { email } = await signInNewPerson({ ...device, name: "Dana Cole" });
  const key = uniqueTag();

  await makeSchool({
    classes: CLASSES,
    key,
    name: "Riverbend School",
    staff: [{ email, name: ["Dana", "Cole"], role: "principal" }, COUNSELOR],
  });

  await page.goto(`/classes/${seededClassId(key, "6A")}/keys`);
  await page.getByRole("button", { name: "Make the code" }).click();
  const onBoard = await page.getByText(/^\w{3}-\w{3}$/u).innerText();
  await page.getByRole("link", { name: "Their numbers and pictures" }).click();
  await page.getByRole("button", { exact: true, name: "Show their pictures" }).click();

  const pictures = async (name: string) => {
    const words = await page.getByRole("button", { name }).getAttribute("aria-label");

    return (
      /[A-Z][a-z]+(?:, [A-Z][a-z]+)+/u.exec(words?.replace(name, "") ?? "")?.[0].split(", ") ?? []
    );
  };

  await expect(page.getByRole("button", { name: "Hide their pictures" })).toBeVisible();

  // The box draws the dash itself, so nobody types it.
  const code = onBoard.replace("-", "");
  return { ava: await pictures("Ava Moss"), ben: await pictures("Ben Ito"), code };
}

async function tapPictures(page: Page, pictures: readonly string[]) {
  for (const name of pictures) {
    // oxlint-disable-next-line no-await-in-loop -- A child taps one after another.
    await page.getByRole("button", { exact: true, name }).click();
  }
}

/** A tablet nobody has signed in on, where no adult is signed in on Zoonk either. */
async function openTablet(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL });
  return { context, page: await context.newPage() };
}

test("two children take turns on one tablet, and the second finds nothing of the first", async ({
  baseURL,
  browser,
  context,
  page: teacher,
}) => {
  const { ava, ben, code } = await openKeys(teacher, { baseURL, context });
  const tablet = await openTablet(browser, baseURL);
  const { page } = tablet;

  await page.goto("/student");
  await page.getByRole("textbox", { name: "Your class’s code" }).pressSequentially(code);

  await expect(page.getByRole("heading", { name: "What’s your number?" })).toBeVisible();
  await expect(page.getByText(/Ava|Ben/u)).toHaveCount(0);

  await page.getByRole("button", { exact: true, name: "1" }).click();
  await tapPictures(page, ava);

  await expect(page).toHaveURL(/\/today$/u);

  await page.getByRole("button", { name: "Ava Moss" }).click();
  await page.evaluate(() => localStorage.setItem("an answer not sent yet", "42"));
  await page.getByRole("menuitem", { name: "Log out" }).click();

  // The tablet knows the class now, so nobody types its code again.
  await expect(page.getByRole("heading", { name: "What’s your number?" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.length)).toBe(0);

  await page.goBack();

  await expect(page.getByText("Ava")).toHaveCount(0);

  await page.goto("/");

  await expect(page).toHaveURL(/\/student$/u);

  await page.getByRole("button", { exact: true, name: "2" }).click();
  await tapPictures(page, ben);

  await expect(page.getByRole("button", { name: "Ben Ito" })).toBeVisible();
  await expect(page.getByText("Ava")).toHaveCount(0);

  await tablet.context.close();
});

test("five wrong tries send a child to their teacher, whose Today says who can’t get in", async ({
  baseURL,
  browser,
  context,
  page: teacher,
}) => {
  const { ava, code } = await openKeys(teacher, { baseURL, context });
  const wrong = ava.map(() => (ava[0] === "Cat" ? "Sun" : "Cat"));
  const tablet = await openTablet(browser, baseURL);
  const { page } = tablet;

  await page.goto("/student");
  await page.getByRole("textbox", { name: "Your class’s code" }).pressSequentially(code);
  await page.getByRole("button", { exact: true, name: "1" }).click();

  const missOnce = async () => {
    await tapPictures(page, wrong);

    await expect(page.getByText("Not those. Try again.")).toBeAttached();
  };

  for (let tries = 1; tries < WRONG_TRIES; tries += 1) {
    // oxlint-disable-next-line no-await-in-loop -- One try after another.
    await missOnce();
  }

  await tapPictures(page, wrong);

  await expect(
    page.getByRole("heading", { name: "Put your hand up. Your teacher will let you in." }),
  ).toBeVisible();

  await teacher.goto("/today");

  await expect(teacher.getByRole("heading", { name: /Ava Moss can’t log in/u })).toBeVisible();

  await teacher.getByRole("link", { name: "Help Ava Moss" }).click();

  await expect(teacher.getByRole("button", { name: /Ava Moss.*Can’t get in/u })).toBeVisible();

  await tablet.context.close();
});

test("somebody taken out of a school hears it with their next tap, and their other school works", async ({
  baseURL,
  browser,
  context,
  page: principal,
}) => {
  const { email: dana } = await signInNewPerson({ baseURL, context, name: "Dana Cole" });
  const theirs = await openTablet(browser, baseURL);

  const { email: marina } = await signInNewPerson({
    baseURL,
    context: theirs.context,
    name: "Marina Alves",
  });

  const teaches = { email: marina, name: ["Marina", "Alves"], place: { inClass: "6A" } } as const;

  await Promise.all([
    makeSchool({
      classes: CLASSES,
      name: "Riverbend School",
      staff: [
        { email: dana, name: ["Dana", "Cole"], role: "principal" },
        { ...teaches, role: "teacher" },
      ],
    }),
    makeSchool({
      classes: CLASSES,
      name: "Hilltop School",
      staff: [{ ...teaches, role: "teacher" }],
    }),
  ]);

  const { page } = theirs;
  await page.goto("/today");
  await page.getByRole("button", { name: /open another school/u }).click();
  await page.getByRole("menuitemradio", { name: /Riverbend School/u }).click();

  const menu = page.getByRole("button", { name: /Riverbend School/u });

  await expect(menu).toBeVisible();

  await principal.goto("/people/staff");
  await principal.getByRole("link", { name: /Marina Alves/u }).click();
  await principal.getByRole("button", { name: "Remove from the school" }).click();

  await principal
    .getByRole("alertdialog")
    .getByRole("button", { name: "Remove from the school" })
    .click();

  await expect(principal).toHaveURL(/\/people\/staff/u);
  await expect(principal.getByRole("link", { name: /Marina Alves/u })).toBeHidden();

  await page.reload();

  await expect(page.getByText("You’re not at Riverbend School anymore.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Hilltop School/u })).toBeVisible();

  await theirs.context.close();
});

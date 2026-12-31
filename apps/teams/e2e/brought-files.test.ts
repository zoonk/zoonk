import { join } from "node:path";
import { type Page } from "@playwright/test";
import { expect, test } from "@zoonk/e2e/fixtures";
import { expectHydrated } from "@zoonk/e2e/hydration";
import { openOwnCompany } from "./_test-utils/own-company";

const FILES = join(
  import.meta.dirname,
  "../../../packages/core/src/teams/joining/list/_test-fixtures",
);

type Picked = Parameters<ReturnType<Page["locator"]>["setInputFiles"]>[0];

/** Playwright picks a file the moment the page is drawn, before anything listens to it. */
async function drop(page: Page, { file, path }: { file: Picked; path: string }) {
  await page.goto(path);

  if (path.endsWith("/people/add")) {
    const list = page.getByRole("button", { name: "Paste a list, or drop a file" });
    await expectHydrated(list);
    await list.click();
  }

  const input = page.locator("input[type=file]").first();
  await expectHydrated(input);
  await input.setInputFiles(file);
}

// What reads these files works from source and can still fail once it's built, so only a real build can say.
for (const name of ["people.xlsx", "people.docx", "people.pdf"]) {
  test(`a company drops ${name} to bring its people and their old training`, async ({
    baseURL,
    context,
    page,
  }) => {
    const address = await openOwnCompany({ baseURL, context });

    const file = join(FILES, name);
    await drop(page, { file, path: `/c/${address}/people/add` });

    await expect(page.getByText("Joanne Walker").first()).toBeVisible();

    await drop(page, { file, path: `/c/${address}/required/past` });

    await expect(page.getByText("Joanne Walker").first()).toBeVisible();
  });
}

test("a file we can't open is said to be that, never a list with nobody on it", async ({
  baseURL,
  context,
  page,
}) => {
  const address = await openOwnCompany({ baseURL, context });

  await drop(page, {
    file: { buffer: Buffer.from("PK"), mimeType: "", name: "people.xlsx" },
    path: `/c/${address}/people/add`,
  });

  await expect(page.getByText("We couldn’t open that file.").first()).toBeVisible();
});

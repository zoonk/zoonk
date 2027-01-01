import { expect, test } from "@zoonk/e2e/fixtures";
import { sha256 } from "@zoonk/utils/sha256";
import { practicePageSchema } from "../../../packages/ai/src/tasks/practice/practice-page";
import { db, eq, foundRow, tables } from "../../../packages/db/src/index";
import { openOwnCompany } from "./_test-utils/own-company";

/** As if our test of the page had found that the other person says the least they'd accept. */
async function findWrong(company: string): Promise<void> {
  const { organizationId } = foundRow(
    await db.query.teamsCompanies.findFirst({ where: { address: company } }),
  );

  const { editedPage, id } = foundRow(
    await db.query.teamsSituations.findFirst({ where: { organizationId } }),
  );

  await db
    .update(tables.teamsSituations)
    .set({
      test: { problems: ["saysLimit"], wins: { good: 0, lazy: 0, rude: 0 } },
      testedHash: sha256(JSON.stringify(practicePageSchema.parse(editedPage))),
    })
    .where(eq(tables.teamsSituations.id, id));
}

test("whoever runs training changes what somebody wants, and people keep the one from before until it's ready", async ({
  baseURL,
  context,
  page,
}) => {
  const company = await openOwnCompany({ baseURL, context });
  const before = "A sofa with nothing wrong with it, soon.";
  const after = "A sofa with nothing wrong with it, by Thursday.";

  await page.goto(`/c/${company}/practice`);
  await page.getByText("Your driver just left me a sofa").click();
  await page.getByRole("link", { name: "Read the script" }).click();
  await page.getByRole("button", { name: `What Diane wants ${before}` }).click();

  const field = page.getByRole("dialog").getByRole("textbox", { name: "What Diane wants" });

  await expect(field).toHaveValue(before);

  await field.fill(after);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();

  await expect(page.getByRole("dialog")).toHaveCount(0);

  await expect(
    page.getByRole("button", { name: `${after} People still have: ${before}` }),
  ).toBeVisible();

  await expect(page.getByRole("button", { name: "It’s ready" })).toBeVisible();

  await findWrong(company);
  await page.getByRole("link", { name: "Diane" }).click();

  // The one part to change says what to do there, and nobody gets it meanwhile.
  await expect(page.getByRole("button", { name: /^What Diane/u })).toHaveText(
    /Diane says right away the least that would do/u,
  );

  await expect(page.getByRole("button", { name: /^What /u })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "It’s ready" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Give it to…" })).toHaveCount(0);

  await page.getByRole("button", { name: "Undo the changes" }).click();

  await expect(page.getByRole("button", { name: "Give it to…" })).toBeVisible();

  await page.getByRole("link", { name: "Read the script" }).click();

  await expect(page.getByRole("button", { name: `What Diane wants ${before}` })).toBeVisible();
  await expect(page.getByRole("button", { name: "It’s ready" })).toHaveCount(0);
});

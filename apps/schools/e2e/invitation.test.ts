import { randomUUID } from "node:crypto";
import { expect, test } from "@zoonk/e2e/fixtures";
import { type InvitedTeacher } from "../../../packages/core/scripts/write-invitation";
import { runInCore } from "./run-in-core";
import { signInTeacher } from "./teacher";

test("an emailed invitation opens in the school's language and lets a new teacher in with one press", async ({
  baseURL,
  browser,
  context,
}) => {
  const { classId, schoolId } = await signInTeacher({ baseURL, context, isPrincipal: true });

  const invited: InvitedTeacher = {
    app: baseURL ?? "",
    classId,
    email: `iris-${randomUUID()}@example.com`,
    familyName: "Vale",
    givenName: "Iris",
    language: "en",
    schoolId,
  };

  const theirs = await browser.newContext({ baseURL, locale: "pt-BR" });
  const page = await theirs.newPage();
  await page.goto(await runInCore("write-invitation.ts", invited));

  await expect(page.getByRole("heading", { name: "Riverbend School" })).toBeVisible();
  await expect(page.getByText("Iris Vale")).toBeVisible();

  // Their address and their name are in the invitation, so nobody types them.
  await page.getByRole("button", { name: "Join" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Classes" })).toBeVisible();

  await theirs.close();
});

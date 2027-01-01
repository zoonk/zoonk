import { expect, test } from "@zoonk/e2e/fixtures";
import { addIsoDays, getIsoDay, getWeekday } from "@zoonk/utils/calendar-day";
import { signInTeacher } from "./teacher";

const SATURDAY = 6;
/** As far ahead as the first week shows. */
const DAYS_AHEAD = [1, 2, 3, 4, 5, 6];

test("a teacher offers a weekend morning from half past nine, and the week shows it", async ({
  baseURL,
  context,
  page,
}) => {
  await signInTeacher({ baseURL, context });
  const today = getIsoDay({ now: new Date(), timeZone: "America/Los_Angeles" });

  const weekend =
    DAYS_AHEAD.map((days) => addIsoDays({ day: today, days })).find(
      (day) => getWeekday(day) % SATURDAY === 0,
    ) ?? "";

  await page.goto("/messages/meetings");
  await page.getByRole("button", { name: "Other hours" }).click();

  const sheet = page.getByRole("dialog", { name: "Other hours" });

  await expect(sheet.getByRole("button", { name: /^Send to/u })).toBeDisabled();

  await sheet.getByLabel("Day").fill(weekend);
  await sheet.getByLabel("Starts").fill("09:30");
  await sheet.getByLabel("Ends").fill("10:30");
  await sheet.getByRole("button", { name: /^Send to/u }).click();

  await expect(page.getByRole("button", { name: /^S.*, 9:00 AM, Still free$/u })).toBeVisible();

  await page.getByRole("button", { name: /^S.*, 10:00 AM, Still free$/u }).click();

  await expect(page.getByRole("dialog").getByText("10:20 AM")).toBeVisible();
});

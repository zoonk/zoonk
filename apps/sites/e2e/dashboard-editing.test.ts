import { type Page } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { siteAccount } from "./site-account";
import { expect, test } from "./test";
import { subscribeCompany } from "./visited-company";

async function ownCompany() {
  const [account, company] = await Promise.all([siteAccount(), brandSiteFixture()]);
  const organizationId = company.organization.id;

  await Promise.all([
    subscribeCompany(organizationId),
    prisma.member.create({ data: { organizationId, role: "owner", userId: account.userId } }),
  ]);

  return { ...company, cookie: account.cookies, host: `${company.organization.slug}.zoonk.app` };
}

/** Keeps what the page sends from here on waiting, until it's let go. */
async function holdActions(page: Page, answer: (body: string) => string = (body) => body) {
  const gate = Promise.withResolvers<null>();

  await page.route("**/dashboard/**", async (route) => {
    if (route.request().method() !== "POST") {
      await route.continue();
      return;
    }

    await gate.promise;
    const response = await route.fetch();
    await route.fulfill({ body: answer(await response.text()), response });
  });

  return () => gate.resolve(null);
}

test("keeps what someone typed when a teammate changed it first, and takes no edit it wouldn't save", async ({
  page,
  visitSite,
}) => {
  const { cookie, host, page: words } = await ownCompany();
  const origin = await visitSite({ cookie, host });
  await page.goto(`${origin}/dashboard/settings/page`);

  const question = page.getByRole("textbox", { name: "Your question" });
  const example = page.getByRole("textbox", { name: "Example answer" });
  const publish = page.getByRole("button", { name: "Publish" });

  await question.fill("Which bill is late?");
  await example.fill("chase a late bill");

  await prisma.brandPage.update({
    data: { question: "Who owes you money?" },
    where: { id: words.id },
  });

  const letGo = await holdActions(page);
  await publish.click();

  await expect(question).toBeDisabled();
  await expect(example).toBeDisabled();

  letGo();

  await expect(page.getByText("changed this to “Who owes you money?”")).toBeVisible();
  await expect(question).toHaveValue("Which bill is late?");

  await expect
    .poll(() => prisma.brandPage.findUniqueOrThrow({ where: { id: words.id } }))
    .toMatchObject({ example: "chase a late bill", question: "Who owes you money?" });

  await publish.click();

  await expect
    .poll(() => prisma.brandPage.findUniqueOrThrow({ where: { id: words.id } }))
    .toMatchObject({ question: "Which bill is late?" });
});

test("never puts a late AI answer over what someone typed meanwhile", async ({
  page,
  visitSite,
}) => {
  const { answer, cookie, host } = await ownCompany();
  const origin = await visitSite({ cookie, host });

  await page.goto(
    `${origin}/dashboard/courses/${answer.course.id}/${answer.lessons[0]?.lesson.id}`,
  );

  await page.getByRole("button", { name: "Change this line" }).first().click();
  const line = page.getByRole("textbox", { name: "New text" });
  const request = page.getByRole("textbox", { name: "Say what to change" });

  // No model answers here, so the server's own refusal arrives as the answer it would have been.
  const letGo = await holdActions(page, (body) =>
    body.replace(/\{"status":"\w+"\}/u, '{"status":"ready","text":"The old suggestion"}'),
  );

  await request.fill("Make it shorter");
  await request.press("Enter");
  await line.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("My better version");
  letGo();

  await expect(page.getByRole("button", { name: "Rewrite this line" })).toBeEnabled();
  await expect(line).toHaveText("My better version");
  await expect(request).toHaveValue("Make it shorter");

  await request.press("Enter");

  await expect(line).toHaveText("The old suggestion");
});

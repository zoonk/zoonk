const link = (state: string) =>
  `/auth/login?${new URLSearchParams({
    locale: "en",
    redirectTo: `http://localhost:3000/auth/callback?next=%2Fplan&state=${state}`,
  }).toString()}`;

const madeAt = (time: number) => `${time.toString(16)}-${"ab".repeat(32)}`;

export default async function steps({ page, shot }: any) {
  const askForCode = async (state: string) => {
    await page.goto(link(state));
    await page.getByLabel("Email").fill("learner@zoonk.test");
    await page.getByRole("button", { exact: true, name: "Continue" }).click();
  };

  const say = async (name: string) => {
    await page.waitForTimeout(1500);
    const text = (await page.locator("body").innerText()).replaceAll(/\s+/gu, " ");
    const links = await page.locator("a").evaluateAll((all: any[]) => all.map((a) => a.href));
    process.stdout.write(`PROVE ${name}: ${text} || ${links.join(" ")}\n`);
  };

  await askForCode(madeAt(Date.now() - 3_600_000));
  await page
    .getByText(/Check your email|Logging in took too long/u)
    .first()
    .waitFor();
  await say("OLD LINK");
  await shot("an hour-old login link, after Continue");

  await askForCode(madeAt(Date.now()));
  await page.getByRole("heading", { name: "Check your email" }).first().waitFor();
  await say("NEW LINK");
  await shot("a new login link, after Continue");

  await askForCode("ab".repeat(32));
  await page
    .getByText(/Check your email|Logging in took too long/u)
    .first()
    .waitFor();
  await say("LINK FROM BEFORE THE RELEASE");
}

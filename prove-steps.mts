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

  await askForCode(madeAt(Date.now() - 3_600_000));
  await page
    .getByText(/Check your email|Logging in took too long/u)
    .first()
    .waitFor();
  await shot("an hour-old login link, after Continue");

  await askForCode(madeAt(Date.now()));
  await page.getByRole("heading", { name: "Check your email" }).first().waitFor();
  await shot("a new login link, after Continue");
}

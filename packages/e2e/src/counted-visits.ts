import { type Browser, expect } from "@playwright/test";

const START = 100;
const END = 200;

/** Nobody has said yes here, so only where the law asks for none is a visit counted. */
export const COUNTED_VISITS = [
  { country: "DE", isCounted: false },
  { country: "US", isCounted: true },
];

export async function expectVisitCounted({
  baseURL,
  browser,
  country,
  isCounted,
  next = "/terms",
}: {
  baseURL: string | undefined;
  browser: Browser;
  country: string;
  isCounted: boolean;
  /** Another public page of the site. */
  next?: string;
}): Promise<void> {
  const context = await browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-vercel-ip-country": country },
  });

  const page = await context.newPage();
  const counts: string[] = [];

  page.on("request", (request) =>
    counts.push(...(/\/_vercel\/insights\//u.exec(request.url()) ?? [])),
  );

  await page.goto("/pricing");

  // A pointer goes on moving, so what it did before the page listened doesn't matter.
  await expect
    .poll(async () => {
      await page.mouse.move(START, START);
      await page.mouse.move(END, END);
      const cookies = await context.cookies();
      return cookies.find(({ name }) => name === "ZOONK_COUNTRY")?.value;
    })
    .toBe(country);

  if (isCounted) {
    await expect.poll(() => counts.length).toBeGreaterThan(0);
  } else {
    // The script would have been asked for by the time the next page is open.
    await page.goto(next);
    await page.mouse.move(START, START);

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    expect(counts).toStrictEqual([]);
  }

  await context.close();
}

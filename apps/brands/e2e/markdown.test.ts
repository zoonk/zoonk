import { expect, test } from "@playwright/test";

const BROWSER = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
const AGENT = "text/markdown, text/html, */*";

test("an AI agent reads a page's prices as Markdown, and a browser gets the page", async ({
  request,
}) => {
  const get = async (path: string, accept: string) => {
    const response = await request.get(`${process.env.E2E_BASE_URL}${path}`, {
      headers: { accept },
    });

    const [type] = (response.headers()["content-type"] ?? "").split(";");
    return { status: response.status(), text: await response.text(), type };
  };

  const [asked, written, page, htmlFirst, refused, missing, list] = await Promise.all([
    get("/pt/pricing", AGENT),
    get("/pt/pricing.md", "*/*"),
    get("/pt/pricing", BROWSER),
    get("/pt/pricing", "text/html;q=1.0, text/markdown;q=0.5"),
    get("/pt/pricing", "text/markdown;q=0, */*"),
    get("/pt/nothing.md", AGENT),
    get("/llms.txt", "*/*"),
  ]);

  expect(asked).toMatchObject({ status: 200, type: "text/markdown" });
  expect(asked.text).toMatch(/^\*\*US\$\s49\*\* por mês$/mu);
  expect(written).toStrictEqual(asked);
  expect(page).toMatchObject({ status: 200, type: "text/html" });
  expect([htmlFirst.type, refused.type]).toStrictEqual(["text/html", "text/html"]);
  expect(missing.status).toBe(404);
  expect(list.text).toContain("(https://brands.zoonk.com/pricing.md): ");
});

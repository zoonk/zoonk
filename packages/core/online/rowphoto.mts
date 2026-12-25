import { LAPTOP, PHONE, type World, fact, look, note, openBrowser, pause, step } from "./base.mts";
import { fillCertificate, makeCompany, openMember } from "./company.mts";

/** A certificate somebody photographed, and one that's a PDF, where an owner checks them. No model reads either. */
export async function rowphoto(world: World) {
  const company = await makeCompany();
  const { address } = company;
  const worker = await openMember(world, company, "worker");
  const desk = await (await openBrowser()).newPage({ viewport: { height: 700, width: 960 } });
  await desk.setContent(`<body style="margin:0;font-family:Georgia,serif;background:#fffdf6"><div style="margin:40px;border:6px double #444;padding:60px;text-align:center"><h1>Certificate of Completion</h1><h2>Noah Reyes</h2><h2>First Aid and CPR</h2><p>given by Harbor Safety School on November 12, 2026</p></div>`);
  const files = [{ buffer: await desk.screenshot(), mimeType: "image/png", name: "c.png" }, { buffer: await desk.pdf(), mimeType: "application/pdf", name: "c.pdf" }];
  for (const [at, file] of files.entries()) await step("photo", `A colleague sends a certificate as ${file.mimeType}`, async () => {
    await worker.page.goto(`/c/${address}/add-certificate`);
    const seen = worker.page.getByRole("button", { name: "Got it" });
    if (await seen.or(worker.page.locator("input[type=file]")).first().waitFor({ state: "attached" }).then(() => seen.count())) await seen.click();
    await pause(1500);
    await worker.page.locator("input[type=file]").first().setInputFiles(file);
    await fillCertificate(worker.page, at ? "Forklift" : "First Aid and CPR");
    if (!at) await look(worker.page, "photo-phone-sending");
    await worker.page.getByRole("button", { name: "Add it" }).click();
    await worker.page.waitForURL(/\/courses\/certificates/u);
  }, worker.page);
  // The page asks about one certificate at a time.
  const people = { laptop: (await openMember(world, company, "owner", LAPTOP)).page, phone: (await openMember(world, company, "owner", PHONE)).page };
  for (const [name, page] of Object.entries(people)) await step("photo", `The photo, where an owner checks it, on a ${name}`, async () => {
    await page.goto(`/c/${address}/required/certificates`);
    const photo = page.getByRole("img", { name: "Photo of the certificate" });
    await photo.waitFor(); await pause(2500);
    const size = await photo.evaluate((one) => `${(one as HTMLImageElement).naturalWidth}×${(one as HTMLImageElement).naturalHeight}`);
    await look(page, `photo-${name}`);
    if (size.startsWith("0")) throw new Error(`It's drawn ${size}`);
    note("DRAWN", size);
    return `drawn, ${size}`;
  }, page);
  await step("photo", "“It's good”, and the PDF comes next, as its name with “Open the file”", async () => {
    await people.laptop.getByRole("button", { name: "It’s good" }).click();
    for (const [name, page] of Object.entries(people)) {
      if (name === "phone") await page.reload();
      await page.getByText("Open the file").waitFor(); await pause(1000);
      await look(page, `photo-pdf-${name}`);
      if (await page.getByRole("img", { name: "Photo of the certificate" }).count()) throw new Error("A PDF is drawn as a picture");
    }
  }, people.laptop);
  fact("photo", "NOTE\tthe model's reading of a photo was stopped in the browser, so nothing was spent");
}

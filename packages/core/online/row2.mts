import { createHash } from "node:crypto";
import { type Page } from "@playwright/test";
import { LAPTOP, type World, fact, hide, look, note, openBrowser, pause, headersFor, step } from "./base.mts";
import { fillCertificate, makeCompany, openMember, readLedger } from "./company.mts";
import { database } from "./sign-in.mts";

const POLICY = ["Returns at Finch Home", "1. A sofa can come back within 30 days of delivery, with its receipt. After 30 days it can only be exchanged.", "2. A mattress that was opened can’t come back, unless it has a fault.", "3. Refunds over $500 are approved by the store manager, Ruth Adler, and by nobody else."];
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex").slice(0, 12);

type Team = Awaited<ReturnType<typeof makeCompany>>;
/** The same address, asked for by each of them in turn. */
async function askEach(world: World, path: string, asked: Record<string, [Team, string] | null>) {
  const said: string[] = [];
  let first = "";
  for (const [who, member] of Object.entries(asked)) {
    const url = path.startsWith("http") ? path : world.teams.base + path;
    const cookie = member?.[0].people[member[1]]!.cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
    const response = await fetch(url, { headers: { ...headersFor(world, url), ...(cookie && { cookie }) }, redirect: "manual" });
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (response.status === 200 && !first) first = `${response.headers.get("content-type")}, ${bytes.length} bytes, ${sha(bytes)}, cache-control ${response.headers.get("cache-control")}`;
    said.push(`${who} ${response.status}${response.status === 200 ? ` (${bytes.length} bytes)` : ""}`);
    if (!member && response.status === 200 && response.headers.get("content-type")?.includes("html")) note("SIGNED OUT", path, new TextDecoder().decode(bytes).replaceAll(/<[^>]+>/gu, " ").replaceAll(/\s+/gu, " ").slice(0, 400));
  }
  return `${said.join(", ")} (${first})`;
}

async function draw(page: Page, html: string) {
  await page.setContent(`<body style="margin:0;font-family:Georgia,serif;background:#fffdf6">${html}</body>`);
}

export async function row2(world: World) {
  const { db, foundRow, make } = await database();
  const [company, other] = [await makeCompany({ people: { owner: ["Paula Nunes", "owns"], peer: ["Lia Torres", "learns"], worker: ["Noah Reyes", "learns"] } }), await makeCompany({ name: "Elsewhere" })];
  const { address, organizationId } = company;
  const { page } = await openMember(world, company, "owner", LAPTOP);
  const worker = await openMember(world, company, "worker");
  const desk = await (await openBrowser()).newPage({ viewport: { height: 700, width: 900 } });
  const everybody = { "the owner": [company, "owner"], "the worker": [company, "worker"], "a colleague": [company, "peer"], "another company’s owner": [other, "owner"], "nobody signed in": null } as Record<string, [Team, string] | null>;

  await step("2", "A policy as a PDF goes up and is read", async () => {
    await draw(desk, `<div style="padding:60px">${POLICY.map((line, at) => (at ? `<p>${line}</p>` : `<h1>${line}</h1>`)).join("")}</div>`);
    const pdf = await desk.pdf({ format: "A4" });
    await page.goto(`/c/${address}/courses/documents`);
    await look(page, "2-documents-empty");
    const from = Date.now();
    await page.locator("input[type=file]").first().setInputFiles({ buffer: pdf, mimeType: "application/pdf", name: "Returns policy.pdf" });
    const find = () => db.query.brandDocuments.findFirst({ orderBy: { createdAt: "desc" }, where: { organizationId } });
    let document = await find();
    for (let n = 0; n < 60; n += 1) { document = await find(); const pages = await db.query.sources.findMany({ where: { organizationId } }).catch(() => []); if (document && pages.some(({ extractedText }) => extractedText?.includes("Ruth Adler"))) break; await pause(2000); }
    if (!document) throw new Error("No document was kept");
    const read = Math.round((Date.now() - from) / 1000);
    await page.goto(`/c/${address}/courses/documents`);
    await look(page, "2-documents");
    await page.goto(`/c/${address}/courses/documents/${document.id}`);
    await look(page, "2-document");
    const words = await page.locator("main").innerText();
    for (const part of ["30 days", "$500", "Ruth Adler"]) if (!words.includes(part)) throw new Error(`Its page doesn’t show “${part}”`);
    fact("2", `WHO\tthe PDF itself (sent ${pdf.length} bytes, ${sha(pdf)}): ${await askEach(world, `/api/documents/${address}/${document.id}`, everybody)}`);
    return `read in ${read} s, every rule on its page`;
  }, page);

  await step("2", "A logo goes up and is on every page", async () => {
    await draw(desk, `<div style="width:900px;height:700px;background:#1f6b52;display:grid;place-items:center;color:#fff;font-size:300px">F</div>`);
    const picture = await desk.screenshot();
    await page.goto(`/c/${address}/settings/company`);
    await page.waitForTimeout(1500);
    await page.locator("input[type=file]").first().setInputFiles({ buffer: picture, mimeType: "image/png", name: "logo.png" });
    let logo: string | null = null;
    for (let n = 0; n < 30 && !logo; n += 1) { await pause(1000); logo = foundRow(await db.query.organizations.findFirst({ where: { id: organizationId } })).logo; }
    if (!logo) throw new Error("No logo was kept");
    await look(page, "2-logo");
    await worker.page.goto(`/c/${address}`);
    await pause(1500);
    const drawn = await worker.page.locator("[data-slot=company-mark] img").evaluateAll((all) => all.map((one) => (one as HTMLImageElement).naturalWidth));
    await look(worker.page, "2-logo-worker");
    fact("2", `WHO\tthe logo’s own address (${logo.startsWith("http") ? new URL(logo).host.replace(/^[^.]+/u, "…") : "ours"}): ${await askEach(world, logo, everybody)}`);
    if (!drawn.some((width) => width > 0)) throw new Error("A colleague’s page doesn’t draw it");
  }, page);

  let certificate = "";
  await step("2", "The photo of a certificate: it’s read, sent, and an owner accepts it", async () => {
    await draw(desk, `<div style="margin:40px;border:6px double #444;padding:60px;text-align:center"><h1>Certificate of Completion</h1><p>This certifies that</p><h2>Noah Reyes</h2><p>completed</p><h2>First Aid and CPR</h2><p>given by Harbor Safety School</p><p>on November 12, 2026 · valid until November 12, 2028</p></div>`);
    const photo = await desk.screenshot();
    await worker.page.goto(`/c/${address}/add-certificate`);
    const seen = worker.page.getByRole("button", { name: "Got it" });
    if (await seen.or(worker.page.locator("input[type=file]")).first().waitFor({ state: "attached" }).then(() => seen.count())) { await look(worker.page, "2-notice-first"); await seen.click(); }
    await worker.page.waitForTimeout(1500);
    const from = Date.now();
    await worker.page.locator("input[type=file]").first().setInputFiles({ buffer: photo, mimeType: "image/png", name: "certificate.png" });
    await fillCertificate(worker.page);
    const read = Date.now() - from;
    await look(worker.page, "2-certificate-read");
    const said = await worker.page.locator("main input:not([type=file])").evaluateAll((all) => all.map((one) => (one as HTMLInputElement).value));
    await worker.page.getByRole("button", { name: "Add it" }).click();
    await worker.page.waitForURL(/\/courses\/certificates/u);
    await look(worker.page, "2-certificate-sent");
    await page.goto(`/c/${address}/required/certificates`);
    await page.waitForTimeout(2500);
    await look(page, "2-certificate-check");
    const href = await page.locator('a[href*="/api/proof-files/sent/"]').first().getAttribute("href");
    fact("2", `WHO\tthe photo while it waits: ${await askEach(world, href!, everybody)}`);
    await page.getByRole("button", { name: "It’s good" }).click();
    await page.waitForTimeout(3000);
    await look(page, "2-certificate-accepted");
    const proof = await db.query.teamsProofs.findFirst({ orderBy: { createdAt: "desc" }, where: { organizationId } });
    if (!proof?.fileUrl) throw new Error("It isn’t among the proofs");
    certificate = proof.id;
    hide(proof.fileUrl);
    fact("2", `WHO\tthe photo once accepted: ${await askEach(world, `/api/proof-files/proof/${proof.id}?company=${address}`, everybody)}`);
    fact("2", `WHO\tthe same photo asked of the store itself, with no pass: ${(await fetch(proof.fileUrl).catch(() => null))?.status}`);
    return `up and typed by hand in ${read} ms, ${JSON.stringify(said)}: the paid reading of the photo was stopped`;
  }, page);

  await step("2", "A signed sheet: printed, its photo goes up, and the training is done", async () => {
    // Brazil's work-safety training is signed on paper.
    const brazil = await makeCompany({ country: "BR", pays: false, name: "Ipê", people: { owner: ["Paula Nunes", "owns"], peer: ["Lia Torres", "learns"], worker: ["Noah Reyes", "learns"] }, region: "SP", timeZone: "America/Sao_Paulo" });
    const { requirements } = { requirements: await import("../src/requirements/requirements") } as any;
    const cards = (requirements.LAW_CARDS ?? requirements.listLawCards?.() ?? []) as any[];
    note("cards", cards.length, Object.keys(requirements));
    const owner = await openMember(world, brazil, "owner", LAPTOP);
    await owner.page.goto(`/c/${brazil.address}/required`);
    await look(owner.page, "2-required-brazil");
    const training = await make("teamsTrainings", { cardId: "br-heights", organizationId: brazil.organizationId, state: "ready", title: "Working at heights" });
    await owner.page.goto(`/c/${brazil.address}/required/${training.id}/taught`);
    await owner.page.getByLabel("Taught at").fill("The clinic");
    await owner.page.getByLabel("Taught by").fill("Sam Okafor");
    await owner.page.getByRole("button", { name: "Add people" }).click();
    await owner.page.getByRole("dialog").getByRole("button", { name: "Noah Reyes" }).click();
    await owner.page.getByRole("button", { name: "Record 1 person" }).click();
    await owner.page.waitForTimeout(3000);
    await look(owner.page, "2-taught");
    await owner.page.goto(`/c/${brazil.address}/required/${training.id}`);
    await look(owner.page, "2-sheet-waits");
    await owner.page.goto(`/c/${brazil.address}/sheets/${training.id}`);
    await look(owner.page, "2-sheet-print");
    await draw(desk, `<div style="padding:60px"><h1>Safety at work</h1><p>Noah Reyes finished it at The clinic.</p><p style="font-family:cursive;font-size:40px">Noah Reyes</p></div>`);
    await owner.page.goto(`/c/${brazil.address}/required/${training.id}`);
    await owner.page.waitForTimeout(1500);
    await owner.page.locator("input[type=file]").first().setInputFiles({ buffer: await desk.screenshot(), mimeType: "image/png", name: "sheet.png" });
    let proof: { fileUrl: string | null; id: string } | undefined;
    for (let n = 0; n < 20 && !proof?.fileUrl; n += 1) { await pause(1000); proof = await db.query.teamsProofs.findFirst({ where: { organizationId: brazil.organizationId } }); }
    if (!proof?.fileUrl) throw new Error("No proof was made from the sheet");
    hide(proof.fileUrl);
    await owner.page.reload();
    await look(owner.page, "2-sheet-in");
    const them = { "the owner": [brazil, "owner"], "the worker": [brazil, "worker"], "a colleague": [brazil, "peer"], "another company’s owner": [other, "owner"], "nobody signed in": null } as Record<string, [Team, string] | null>;
    fact("2", `WHO\tthe signed sheet: ${await askEach(world, `/api/proof-files/proof/${proof.id}?company=${brazil.address}`, them)}`);
  }, page);

  await step("2", "The company's data, as files", async () => {
    await page.goto(`/c/${address}/settings/data`);
    await look(page, "2-data");
    const { writeCourse } = await import("./company.mts");
    await writeCourse(organizationId);
    for (const [what, path] of [["courses", `/api/data/${address}/courses`], ["people", `/api/tables/training?company=${address}`], ["proof", `/api/data/${address}/proof`], ["proof pages", `/c/${address}/settings/data/proof`]] as const) {
      fact("2", `WHO\t${what}: ${await askEach(world, path, everybody)}`);
      const cookie = company.people.owner!.cookies.map(({ name, value }) => `${name}=${value}`).join("; ");
      const response = await fetch(world.teams.base + path, { headers: { ...headersFor(world, world.teams.base), cookie }, redirect: "manual" });
      note("FILE", what, response.status, response.headers.get("content-disposition"), (await response.text()).slice(0, 1500));
    }
  }, page);
  await pause(5000);
  fact("2", `COST\t${(await readLedger(organizationId)).words}`);
  note("certificate", certificate);
}

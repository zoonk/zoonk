import { type Page } from "@playwright/test";
import { look, note } from "./base.mts";

/** Stripe's own form, wherever it draws it, filled as a person types and sent. */
export async function fillOnStripe(page: Page, row: string, card: string, said: ReadonlySet<string> = new Set()) {
  // The form is in the page itself, or in a frame of Stripe's own.
  const findForm = async () => { for (const frame of page.frames()) if (await frame.locator("#cardNumber, #payment-numberInput").count().catch(() => 0)) return frame; return null; };
  let form = await findForm();
  for (let n = 0; n < 40 && !form; n += 1) { await page.waitForTimeout(500); form = await findForm(); }
  await page.waitForTimeout(2500);
  await look(page, `${row}-stripe`, { full: false });
  note("STRIPE SAID", form ? "form is there" : "no form", ...said);
  if (!form) {
    note("BROWSER", await page.evaluate(() => `${navigator.userAgent} webdriver=${navigator.webdriver}`));
    for (const frame of page.frames()) note("FRAME", frame.url().slice(0, 90), (await frame.locator("body").innerText().catch(() => "")).slice(0, 300), await frame.locator("input").evaluateAll((all) => all.map((one) => `${one.id}/${(one as HTMLInputElement).name}`)).catch(() => []));
    throw new Error("Stripe’s page opened, and no frame of it has a place for a card");
  }
  // Stripe has two forms: its older page's own, and the one in a frame it draws for us.
  const at = (older: string, newer: string) => form!.locator(`${older}, ${newer}`).first();
  const number = at("#cardNumber", "#payment-numberInput");
  if (!(await number.isVisible())) await form.getByRole("radio", { name: "Card" }).or(form.getByRole("button", { name: "Card", exact: true })).first().click({ force: true }).catch(() => null);
  await number.scrollIntoViewIfNeeded();
  const type = async (field: ReturnType<typeof at>, words: string) => { await field.click(); await field.pressSequentially(words, { delay: 90 }); };
  const email = form.locator("#linkAuthentication-emailInput"), name = at("#billingName", "#payment-nameInput"), zip = at("#billingPostalCode", "#payment-postalCodeInput"), saves = at("#enableStripePass", "#payment-linkOptInInput"), country = at("#billingCountry", "#payment-countryInput");
  if ((await email.count()) && !(await email.inputValue())) await type(email, "paula@finch.example");
  await type(number, card); await type(at("#cardExpiry", "#payment-expiryInput"), "1234"); await type(at("#cardCvc", "#payment-cvcInput"), "123");
  if (await name.count()) await type(name, "Paula Nunes");
  if (await country.count()) await country.selectOption("US").catch(() => null);
  if (await zip.isVisible().catch(() => false)) await type(zip, "10001");
  if (await saves.isChecked().catch(() => false)) await saves.uncheck({ force: true }).catch(() => null);
  await look(page, `${row}-stripe-filled`, { full: false });
  const buttons: string[] = [];
  let pay: ReturnType<Page["locator"]> | undefined;
  for (const frame of page.frames()) for (const one of await frame.locator("button").all().catch(() => [])) { const words = ((await one.innerText().catch(() => "")) || (await one.getAttribute("aria-label").catch(() => "")) || "").trim(); if (!words) continue; buttons.push(words); if (/^(?:Subscribe|Start|Pay|Save|Set up|Agree|Assinar|Pagar)/iu.test(words) && (await one.isVisible().catch(() => false))) pay = one; }
  note("BUTTONS", ...buttons);
  if (!pay) throw new Error(`No button to pay with: ${buttons.join(", ")}`);
  await pay.click();
}

/** From our page with "Add a card" to Stripe's sandbox page, paid with its test card, and back. */
export async function payOnStripe(page: Page, row: string, card = "4242424242424242") {
  // What Stripe's page itself complains of: a header of ours, a frame that's blocked, or its own robot check.
  const said = new Set<string>(), short = (url: string) => { try { const at = new URL(url); return at.origin + at.pathname.slice(0, 60); } catch { return url.slice(0, 60); } };
  page.on("console", (line) => { if (["error", "warning"].includes(line.type())) said.add(`console ${line.type()}: ${line.text().slice(0, 260)}`); });
  page.on("pageerror", (error) => said.add(`page error: ${error.message.slice(0, 200)}`));
  page.on("requestfailed", (request) => said.add(`failed: ${short(request.url())} ${request.failure()?.errorText}`));
  page.on("response", (response) => { if (response.status() >= 400) said.add(`${response.status()}: ${short(response.url())}`); });
  await page.getByRole("button", { name: "Add a card" }).first().click();
  const inside = page.getByRole("dialog").getByRole("button", { name: /Add a card|Continue/u });
  await page.waitForTimeout(1500);
  if (new URL(page.url()).hostname !== "checkout.stripe.com" && (await inside.count())) { await look(page, `${row}-card-sheet`, { full: false }); await inside.first().click().catch(() => null); }
  await page.waitForURL(/checkout\.stripe\.com/u, { timeout: 40_000 });
  if (!page.url().includes("cs_test_")) throw new Error("This isn't Stripe's test page, so nothing was typed");
  await fillOnStripe(page, row, card, said);
  await page.waitForURL((url) => url.hostname !== "checkout.stripe.com", { timeout: 60_000 }).catch(async (error: unknown) => { note("STRIPE KEPT IT", ...said); for (const frame of page.frames()) note("FRAME", frame.url().slice(0, 90), (await frame.locator("body").innerText().catch(() => "")).slice(0, 300)); await look(page, `${row}-stripe-stuck`, { full: false }); throw error; });
  note("back from Stripe at", new URL(page.url()).pathname);
  await look(page, `${row}-stripe-back`);
  await page.waitForURL((url) => !url.searchParams.has("paid"), { timeout: 30_000 }).catch(() => null);
  await page.waitForTimeout(1500);
  await look(page, `${row}-paid`);
}

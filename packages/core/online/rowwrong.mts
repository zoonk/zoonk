import { LAPTOP, PHONE, type World, look, openPage, step } from "./base.mts";
import { makeCompany, openMember, writeCourse } from "./company.mts";
import { companyPages, readPages } from "./rowended.mts";

/** Another company's owner at every page of this one, at this one's ids under their own address, and a company that isn't there. */
export async function rowwrong(world: World) {
  const [theirs, mine] = [await makeCompany({ name: "Hollybrook" }), await makeCompany({ name: "Elsewhere" })];
  const trainingId = await writeCourse(theirs.organizationId, "Hollybrook only");
  const visitor = await openMember(world, mine, "owner", LAPTOP);
  const paths = companyPages(trainingId), asked = /Page not found|Log in to continue|Hollybrook/u;
  const leaks: string[] = [];
  const watch = async (page: import("@playwright/test").Page, path: string) => { const words = await page.content(); if (/Hollybrook|Noah Reyes/u.test(words.replaceAll(theirs.address, ""))) leaks.push(path || "/"); return ""; };
  await step("wrong", "Another company's owner at every page of a company they aren't in", async () => {
    const said = await readPages(() => openPage(world, visitor.context, "wrong"), theirs.address, paths, asked, watch);
    if (leaks.length || said !== `${paths.length} “Page not found”`) throw new Error(`${said}; its name or people in ${leaks.join(" ") || "none"}`);
    return `${said}, and nothing of the company in any`;
  });
  await step("wrong", "Its course and its people, asked for under their own company's address", async () => {
    const person = theirs.people.worker!.id;
    const ids = [`/courses/${trainingId}`, `/courses/${trainingId}/people`, `/courses/${trainingId}/draft`, `/courses/${trainingId}/changes`, `/required/${trainingId}`, `/people/${person}`, `/people/${person}/first-month`];
    const said = await readPages(() => openPage(world, visitor.context, "wrong"), mine.address, ids, asked, watch);
    if (leaks.length || said !== `${ids.length} “Page not found”`) throw new Error(`${said}; leaks ${leaks.join(" ") || "none"}`);
    return said;
  });
  await step("wrong", "What it looks like, and a company that doesn't exist says the same", async () => {
    await visitor.page.goto(`/c/${theirs.address}/people`); await visitor.page.getByRole("heading", { name: "Page not found" }).waitFor(); await look(visitor.page, "wrong-laptop");
    const one = await visitor.page.locator("body").innerText();
    await visitor.page.goto("/c/nobody-has-this-name/people"); await visitor.page.getByRole("heading", { name: "Page not found" }).waitFor();
    const other = await visitor.page.locator("body").innerText();
    const phone = await openMember(world, mine, "owner", PHONE);
    await phone.page.goto(`/c/${theirs.address}`); await phone.page.getByRole("heading", { name: "Page not found" }).waitFor(); await look(phone.page, "wrong-phone");
    if (one !== other) throw new Error("The two answers differ, so one tells a company is there");
    return "word for word";
  }, visitor.page);
}

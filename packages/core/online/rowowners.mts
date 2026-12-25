import { LAPTOP, PHONE, type World, assert, headersFor, look, note, pause, step } from "./base.mts";
import { makeCompany, openMember, writeCourse } from "./company.mts";
import { database } from "./sign-in.mts";

/** A company's only owner deletes their account: with somebody else who runs it, and with nobody. */
export async function rowowners(world: World) {
  const { db } = await database();
  const leave = async (company: Awaited<ReturnType<typeof makeCompany>>) => {
    const cookie = company.people.owner!.cookies.map(({ name, value }) => `${name}=${value}`).join("; "), base = world.api.base;
    const response = await fetch(`${base}/v1/me`, { body: "{}", headers: { ...headersFor(world, base), "content-type": "application/json", cookie, origin: base }, method: "DELETE" });
    note("DELETED", response.status, (await response.text()).slice(0, 200));
    assert.equal(response.status, 200); await pause(6000);
  };
  const people = (id: string) => db.query.teamsPeople.findMany({ columns: { name: true, role: true, userId: true }, where: { organizationId: id } });
  await step("owners", "With somebody else who runs it", async () => {
    const company = await makeCompany({ people: { owner: ["Paula Nunes", "owns"], runner: ["Bruno Alves", "runs"], worker: ["Noah Reyes", "learns"] } });
    await writeCourse(company.organizationId);
    const runner = await openMember(world, company, "runner", LAPTOP);
    await runner.page.goto(`/c/${company.address}`); await runner.page.waitForTimeout(2000); await look(runner.page, "owners-before");
    await leave(company);
    note("PEOPLE", await people(company.organizationId));
    await runner.page.goto(`/c/${company.address}`); await runner.page.getByText("You’re the owner now").waitFor(); await look(runner.page, "owners-now-owns");
    await runner.page.getByText("You’re the owner now").click(); await runner.page.getByRole("heading", { level: 1, name: "Plan and bills" }).waitFor(); await look(runner.page, "owners-now-billing");
    await runner.page.goto(`/c/${company.address}/people`); await runner.page.waitForTimeout(1500); await look(runner.page, "owners-people");
    const phone = await openMember(world, company, "runner", PHONE); await phone.page.goto(`/c/${company.address}`); await phone.page.waitForTimeout(2000); await look(phone.page, "owners-now-owns-phone");
    return "whoever ran it owns it, reads so on Today, and that opens the plan";
  });
  await step("owners", "With nobody else who could run it", async () => {
    const company = await makeCompany();
    await writeCourse(company.organizationId);
    await leave(company);
    const row = await db.query.teamsCompanies.findFirst({ where: { organizationId: company.organizationId } });
    note("PEOPLE", await people(company.organizationId), row);
    const worker = await openMember(world, company, "worker");
    await worker.page.goto(`/c/${company.address}`); await worker.page.waitForTimeout(2500); await look(worker.page, "owners-closed-colleague");
    if (!row?.closedAt) throw new Error("It's still open, with nobody who can stop its plan");
    return `it closed; a colleague reads “${(await worker.page.locator("body").innerText()).replaceAll(/\s+/gu, " ").slice(0, 160)}”`;
  });
}

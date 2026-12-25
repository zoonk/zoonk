import { type World, fact, look, note, step } from "./base.mts";
import { makeCompany, openMember, readLedger } from "./company.mts";
import { database } from "./sign-in.mts";

const ANSWERS = [
  { is: /eighty|Saturday/u, lines: ["We have the same sofa on display at the shop, and a driver free this Friday until eight in the evening. We’d check every seam before it leaves. Would that work for Saturday?", "Yes, I’ll have it checked myself before it leaves, and the pickup and the new one cost you nothing. Friday, by eight. Shall I book it?"] },
  { is: /six|day’s pay/u, lines: ["You shouldn’t lose another day over this. We have the same sofa on display, and our driver can come this Friday between six and eight in the evening. Would you be home?", "So it’s Friday, after six and before eight, and it costs you nothing. Shall I book it?"] },
  { is: /charged|recorded/u, lines: ["You won’t pay anything: not for the pickup, not for the new delivery. I’ll say that plainly. We can bring the same one from our display this Friday.", "Nothing at all, now or later. Friday, by eight in the evening. Shall I book it?"] },
];

export async function row4chat(world: World) {
  const { db, foundRow } = await database();
  const company = await makeCompany();
  const { address, organizationId } = company;
  const { page } = await openMember(world, company, "worker");
  let runId = "";
  if (!(await step("4", "A practice chat starts", async () => {
    const { startReady } = await import("./practice.mts");
    runId = await startReady(world, company, page, "chat");
    await page.getByRole("log").waitFor();
    await look(page, "4-chat-opens", { full: false });
  }, page))) return;

  const lines = () => db.query.practiceLines.findMany({ orderBy: { position: "asc" }, where: { runId } });
  const { page: scene } = foundRow(await db.query.practiceRuns.findFirst({ where: { id: runId } }));
  const path = ANSWERS.find(({ is }) => is.test(JSON.stringify(scene))) ?? ANSWERS[0]!;
  const mine = ["I’m so sorry, Diane, that’s not how it should have arrived. When do you need it by, and is anything else worrying you?", ...path.lines, "It’s booked: this Friday, before eight in the evening, checked and at no cost. Thank you for your patience, Diane.", "You’re all set for Friday. Anything else I can do?"];
  await step("4", "A whole conversation by chat, answered well", async () => {
    const waits: number[] = [];
    for (const words of mine) {
      const box = page.getByRole("textbox");
      if (!(await box.count())) break;
      const before = (await lines()).length, from = Date.now();
      await box.fill(words);
      await page.keyboard.press("Enter");
      let first = 0;
      for (let n = 0; n < 200; n += 1) {
        await page.waitForTimeout(200);
        const now = await lines();
        if (now.length >= before + 2) { first ||= Date.now() - from; if (Date.now() - from > first + 2500) break; }
        if ((await db.query.practiceRuns.findFirst({ where: { id: runId } }))?.endedAt) { first ||= Date.now() - from; break; }
      }
      if (!first) throw new Error(`No answer in 40 s to: ${words}`);
      waits.push(first);
      await look(page, "4-chat", { full: false });
      if ((await db.query.practiceRuns.findFirst({ where: { id: runId } }))?.endedAt) break;
    }
    return `her answers came after ${waits.join(", ")} ms`;
  }, page);
  await step("4", "The review after it", async () => {
    const end = page.getByRole("button", { name: /^End/u });
    if (await end.count()) { await end.first().click(); }
    await page.getByRole("button", { name: "Delete this practice" }).waitFor({ timeout: 60_000 });
    let run = foundRow(await db.query.practiceRuns.findFirst({ where: { id: runId } }));
    for (let n = 0; n < 45 && !(run.result as any)?.review; n += 1) { await page.waitForTimeout(1000); run = foundRow(await db.query.practiceRuns.findFirst({ where: { id: runId } })); }
    await page.waitForTimeout(2500);
    await look(page, "4-chat-review");
    if (!(run.result as any)?.review) throw new Error("No review after 45 s");
    return `written ${Math.round((run.updatedAt.getTime() - run.endedAt!.getTime()) / 100) / 10} s after the conversation ended`;
  }, page);
  note("RUN", await db.query.practiceRuns.findFirst({ where: { id: runId } }), await lines());
  fact("4", `COST\tthe chat: ${(await readLedger(organizationId)).words}`);
}

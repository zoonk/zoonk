import { fileURLToPath } from "node:url";
import { PHONE, type World, closeBrowser, fact, look, note, openBrowser, pause, step } from "./base.mts";
import { makeCompany, openMember, readLedger } from "./company.mts";
import { startReady } from "./practice.mts";
import { database } from "./sign-in.mts";

/** Somebody's phone dies in the middle of a call: nothing tells our server, which has to end it by itself. */
export async function row4hangup(world: World) {
  const { db } = await database();
  await openBrowser(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${fileURLToPath(new URL("./caller.wav", import.meta.url))}%noloop`, "--autoplay-policy=no-user-gesture-required"]);
  const company = await makeCompany();
  const { context, page } = await openMember(world, company, "worker", { ...PHONE, permissions: ["microphone"] });
  await step("4", "A call whose phone died is ended by our server", async () => {
    const runId = await startReady(world, company, page, "phone");
    const find = () => db.query.liveCallConnections.findFirst({ orderBy: { createdAt: "desc" }, where: { conversationId: runId } });
    for (let n = 0; n < 40 && !(await find())?.startedAt; n += 1) await pause(500);
    await pause(6000);
    await look(page, "4-before-it-died", { full: false });
    await context.setOffline(true);
    await closeBrowser();
    const open = await find();
    if (!open?.startedAt) throw new Error("The call never started");
    note("left at", new Date().toISOString(), open);
    // Its own deadline is what's tried, so this waits for it.
    while (Date.now() < open.deadlineAt.getTime() + 90_000) {
      const now = await find();
      if (now?.endedAt) { note("ended", now); return `${now.endReason}, ${Math.round((now.endedAt.getTime() - now.startedAt!.getTime()) / 1000)} s after it started; its deadline was ${Math.round((now.deadlineAt.getTime() - now.startedAt!.getTime()) / 1000)} s`; }
      await pause(5000);
    }
    throw new Error(`Still open 90 s after its deadline: ${(await find())?.state}`);
  });
  await pause(10_000);
  fact("4", `COST\tthe call that died: ${(await readLedger(company.organizationId)).words}`);
}

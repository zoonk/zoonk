import { fileURLToPath } from "node:url";
import { PHONE, type World, fact, look, note, openBrowser, save, step } from "./base.mts";
import { makeCompany, openMember, readLedger } from "./company.mts";
import { startReady } from "./practice.mts";
import { database } from "./sign-in.mts";

/** The browser's own microphone plays a recorded person. What each side sounds like is measured in the page, 20 times a second. */
function hearBothSides() {
  const g = globalThis as any;
  g.sides = [];
  const from = performance.now();
  const listen = (stream: MediaStream, side: string) => {
    const context = new AudioContext(), analyser = context.createAnalyser(), data = new Float32Array(1024);
    context.createMediaStreamSource(stream).connect(analyser);
    void context.resume();
    setInterval(() => { analyser.getFloatTimeDomainData(data); g.sides.push([Math.round(performance.now() - from), side, Number(Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length).toFixed(4))]); }, 50);
  };
  const Real = RTCPeerConnection;
  g.RTCPeerConnection = class extends Real {
    constructor(...args: any[]) {
      super(...args);
      g.made = Math.round(performance.now() - from);
      this.addEventListener("track", (event: any) => listen(event.streams[0] ?? new MediaStream([event.track]), "her"));
      this.addEventListener("connectionstatechange", () => g.sides.push([Math.round(performance.now() - from), `state ${this.connectionState}`, 0]));
    }
    addTrack(track: MediaStreamTrack, ...streams: MediaStream[]) { listen(new MediaStream([track]), "me"); return super.addTrack(track, ...streams); }
  };
}

type Side = [number, string, number];
/** When each side started and stopped talking. Under 0.7 s of quiet is still the same turn. */
export function toTurns(sides: Side[]) {
  const turns: { from: number; side: string; to: number }[] = [];
  for (const [at, side, loud] of sides) {
    if (loud < 0.01) continue;
    const last = turns.findLast((turn) => turn.side === side);
    if (last && at - last.to < 700) last.to = at; else turns.push({ from: at, side, to: at });
  }
  return turns.filter(({ from, to }) => to - from > 120);
}

export async function row4call(world: World) {
  const { db } = await database();
  await openBrowser(["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${fileURLToPath(new URL("./caller.wav", import.meta.url))}%noloop`, "--autoplay-policy=no-user-gesture-required"]);
  const company = await makeCompany();
  const { page } = await openMember(world, company, "worker", { ...PHONE, permissions: ["microphone"] });
  await page.addInitScript(hearBothSides);
  let runId = "", pressed = 0;
  await step("4", "A practice call starts, and she speaks", async () => {
    runId = await startReady(world, company, page, "phone");
    pressed = Date.now();
    const start = page.getByRole("button", { name: "Start call" });
    await page.waitForTimeout(1500);
    if (await start.count()) await start.click().catch(() => null);
    await page.waitForFunction(() => (globalThis as any).sides?.some(([, side, loud]: any) => side === "her" && loud > 0.01), null, { timeout: 30_000 });
    const heard = Date.now() - pressed;
    await look(page, "4-call-on", { full: false });
    return `her first word ${heard} ms after the page of the call opened`;
  }, page);
  if (!runId) return;
  await step("4", "The call goes on to its end", async () => {
    const until = Date.now() + 110_000;
    let ended = false;
    while (Date.now() < until && !ended) {
      await page.waitForTimeout(6000);
      await look(page, "4-call", { full: false });
      ended = (await page.getByRole("button", { name: "Delete this practice" }).count()) > 0;
    }
    if (ended) return "she hung up by our rules";
    const end = page.getByRole("button", { name: /^End/u }).first();
    await end.click();
    await page.getByRole("button", { name: "Delete this practice" }).waitFor({ timeout: 40_000 });
    return "I ended it by its button";
  }, page);
  const sides = ((await page.evaluate(() => (globalThis as any).sides).catch(() => [])) ?? []) as Side[];
  save("4-sides.json", JSON.stringify(sides));
  const turns = toTurns(sides);
  note("TURNS", turns, "STATES", sides.filter(([, side]) => side.startsWith("state")));
  const waits = turns.filter(({ side }) => side === "me").map((mine) => { const next = turns.find((turn) => turn.side === "her" && turn.from > mine.to - 200); return next ? next.from - mine.to : null; });
  fact("4", `MEASURED\tafter the person stops talking, her sound comes in ${waits.join(", ")} ms`);
  await page.waitForTimeout(12_000);
  await look(page, "4-call-review");
  const [lines, connections, run] = await Promise.all([db.query.practiceLines.findMany({ orderBy: { position: "asc" }, where: { runId } }), db.query.liveCallConnections.findMany({ where: { conversationId: runId } }), db.query.practiceRuns.findFirst({ where: { id: runId } })]);
  note("LINES", lines.map(({ mood, side, words }) => [side, mood, words]), "RUN", run);
  note("CONNECTIONS", connections);
  for (const one of connections) fact("4", `MEASURED\tour record of the call: ${one.state}, ${one.endReason}, ${one.liveModel}, ${one.startedAt && one.endedAt ? Math.round((one.endedAt.getTime() - one.startedAt.getTime()) / 1000) : "?"} s, held ${one.heldSeconds} s, cost ${one.costMicros} micros`);
  await page.waitForTimeout(8000);
  fact("4", `COST\tthe call: ${(await readLedger(company.organizationId)).words}`);
}

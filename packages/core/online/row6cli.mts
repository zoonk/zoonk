import { execFile, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { type World, assert, headersFor, note, step } from "./base.mts";
import { makeCompany, writeCourse } from "./company.mts";
import { database } from "./sign-in.mts";

const PORT = 41_744, HERE = `http://localhost:${PORT}`;
const CLI = fileURLToPath(new URL("../../../apps/cli/src/company/main.ts", import.meta.url));

/** The command line as a customer runs it. It can't carry Vercel's pass, so a relay on this machine adds it and changes nothing else. */
export async function row6cli(world: World) {
  const { db, eq, make, matching, tables } = await database();
  const company = await makeCompany();
  const { address, organizationId } = company, owner = company.people.owner!;
  const trainingId = await writeCourse(organizationId);
  const group = await make("teamsGroups", { name: "Support", organizationId });
  await db.update(tables.teamsCompanies).set({ aiProposes: true }).where(eq(tables.teamsCompanies.organizationId, organizationId));
  const relay = createServer(async (request, response) => {
    const chunks: Buffer[] = []; for await (const chunk of request) chunks.push(chunk as Buffer);
    const headers = Object.fromEntries(Object.entries(request.headers).filter(([name]) => !["connection", "content-length", "host"].includes(name)).map(([name, value]) => [name, String(value)]));
    const url = world.api.base + request.url;
    const answer = await fetch(url, { body: chunks.length ? Buffer.concat(chunks) : undefined, headers: { ...headers, ...headersFor(world, url) }, method: request.method, redirect: "manual" });
    response.writeHead(answer.status, { "content-type": answer.headers.get("content-type") ?? "application/json" }); response.end(Buffer.from(await answer.arrayBuffer()));
  }).listen(PORT);
  const env = { ...process.env, BROWSER: "none", PATH: `/usr/bin:/bin`, XDG_CONFIG_HOME: join(tmpdir(), "cli-home"), ZOONK_API_URL: HERE };
  for (const name of ["NEON_API_KEY", "VERCEL_TOKEN", "DATABASE_URL", "DATABASE_URL_UNPOOLED"]) delete (env as Record<string, string | undefined>)[name];
  const run = async (...args: string[]) => { const { stderr, stdout } = await promisify(execFile)(process.execPath, [CLI, ...args], { env, timeout: 45_000 }); note("CLI", args.join(" "), stdout.slice(0, 1500), stderr.slice(0, 500)); return { json: stdout.trim().startsWith("{") ? JSON.parse(stdout) : null, stderr, stdout }; };

  const signedIn = await step("6", "The command line logs in (its page on zoonk.com not opened)", async () => {
    const login = spawn(process.execPath, [CLI, "login"], { env }); let said = "";
    login.stdout.on("data", (chunk) => { said += chunk; }); login.stderr.on("data", (chunk) => { said += chunk; });
    const done = new Promise<number | null>((resolve) => login.on("exit", resolve));
    for (let n = 0; n < 60 && !/open (https?:\/\/\S+\?\S+?)\)/u.test(said); n += 1) await new Promise((resolve) => { setTimeout(resolve, 500); });
    const address = /open (https?:\/\/\S+\?\S+?)\)/u.exec(said)?.[1]; if (!address) throw new Error(`It never gave an address: ${said.slice(0, 200)}`);
    note("it says", said);
    // Its page is on zoonk.com's own test address, whose checkpoint turns a browser like this one away. So the yes is said
    // on the server, by the same two steps the page takes.
    const { auth } = await import("../../auth/src/testing");
    const userCode = new URL(address).searchParams.get("user_code")!;
    const headers = new Headers({ cookie: owner.cookies.map(({ name, value }) => `${name}=${value}`).join("; ") });
    await auth.api.deviceVerify({ headers, query: { user_code: userCode } });
    await auth.api.deviceApprove({ body: { userCode }, headers });
    const code = await Promise.race([done, new Promise<number>((resolve) => { setTimeout(resolve, 40_000, -1); })]);
    if (code !== 0) throw new Error(`The command line ended with ${code}: ${said.slice(-300)}`);
  });
  if (signedIn) {
    await step("6", "zoonk team show, trainings, training, results, bill", async () => {
      const said: string[] = [];
      for (const args of [["team", "show"], ["team", "trainings"], ["team", "training", trainingId], ["team", "results"], ["team", "bill"]]) {
        const { json, stdout } = await run(...args).catch((error: any) => { note("CLI refused", args.join(" "), error.stderr ?? error); return { json: null, stdout: "", stderr: "" }; });
        for (const name of ["Paula", "Noah", owner.email]) if (stdout.includes(name)) throw new Error(`“zoonk ${args.join(" ")}” says a person’s name or address`);
        said.push(`${args.slice(0, 2).join(" ")} ${json ? "answers" : "FAILS"}`);
      }
      if (said.some((one) => one.endsWith("FAILS"))) throw new Error(said.join(", "));
      return `${said.join(", ")}; no person’s name in any`;
    });
    await step("6", "zoonk team ask, from a file", async () => {
      const file = join(tmpdir(), "request.json");
      writeFileSync(file, JSON.stringify({ give: { by: { days: 7, kind: "daysIn" }, to: { groupIds: [group.id], kind: "teams" }, what: { kind: "training", trainingId } }, reason: "New card machines arrive on Monday", requestKey: "card-machines-2027" }));
      const first = await run("team", "ask", file), again = await run("team", "ask", file);
      assert.equal(first.json.requestId, again.json.requestId);
      return `it gives the link (${new URL(first.json.approveAt).origin === world.teams.base ? "on the right address" : new URL(first.json.approveAt).host}), and the same file asks only once`;
    });
  }
  relay.close(); note(address);
}

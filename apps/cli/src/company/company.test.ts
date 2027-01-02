import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MS_PER_HOUR } from "../../../../packages/utils/src/date.ts";
import { credentialsPath, saveLogin } from "../credentials.ts";
import { COMPANY } from "../program.ts";

const MAIN = join(import.meta.dirname, "main.ts");
const cleanups: (() => void)[] = [];

type Sent = { body: string; method?: string; url?: string };

type Listed = { id: string; product: "brands" | "teams"; slug: string };

function page(slug: string): Listed {
  return { id: `page-${slug}`, product: "brands", slug };
}

function team(slug: string): Listed {
  return { id: `team-${slug}`, product: "teams", slug };
}

/** The real command in its own process, logged in to an API that knows these companies. */
async function companyLine(companies: Listed[]) {
  const sent: Sent[] = [];
  const gotLogin: string[] = [];
  const home = mkdtempSync(join(tmpdir(), "zoonk-company-"));

  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));

    request.on("end", () => {
      const { headers, method, url } = request;
      sent.push({ body: Buffer.concat(chunks).toString(), method, url });

      if (headers.authorization) {
        gotLogin.push(url ?? "");
      }

      response.setHeader("content-type", "application/json");
      const [path = "", query] = (url ?? "").split("?product=");

      const place = {
        headers: { "x-store": "private" },
        pathname: "sources/shot.png",
        url: `http://${headers.host ?? ""}/store/shot.png`,
      };

      const answers: Partial<Record<string, object>> = {
        "/v1/companies": { companies: companies.filter(({ product }) => product === query) },
        "/v1/companies/halden-bikes/pictures/uploads": place,
      };

      response.end(JSON.stringify(answers[path] ?? { ok: true }));
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  cleanups.push(
    () => server.close(),
    () => rmSync(home, { force: true, recursive: true }),
  );

  const { port } = server.address() as AddressInfo;
  const origin = `http://127.0.0.1:${port}`;

  await saveLogin({
    file: credentialsPath({ XDG_CONFIG_HOME: home }, COMPANY),
    login: { accessToken: "access", expiresAt: Date.now() + MS_PER_HOUR, refreshToken: "refresh" },
    origin,
  });

  const run = (...args: string[]) =>
    new Promise<{ code: number | null; error: string }>((resolve) => {
      const child = spawn(process.execPath, [MAIN, ...args, "--api", origin], {
        env: { ...process.env, XDG_CONFIG_HOME: home, ZOONK_BRAND: "", ZOONK_TEAM: "" },
      });

      const errors: Buffer[] = [];
      child.stderr.on("data", (chunk: Buffer) => errors.push(chunk));
      child.on("close", (code) => resolve({ code, error: Buffer.concat(errors).toString() }));
    });

  return { gotLogin, home, run, sent };
}

describe("zoonk", () => {
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it("asks which company instead of guessing one", async () => {
    const mine = [page("halden-bikes"), page("marlow-coffee"), team("finch-home")];
    const { home, run, sent } = await companyLine(mine);
    const file = join(home, "change.json");
    writeFileSync(file, JSON.stringify({ fixes: [] }));

    await expect(run("brand", "changes", "propose", file)).resolves.toMatchObject({
      code: 2,
      error: expect.stringContaining("halden-bikes, marlow-coffee"),
    });

    expect(sent.map(({ url }) => url)).toStrictEqual(["/v1/companies?product=brands"]);

    await run("brand", "changes", "propose", file, "--brand", "marlow-coffee");

    expect(sent.at(-1)).toStrictEqual({
      body: '{"fixes":[]}',
      method: "POST",
      url: "/v1/companies/marlow-coffee/changes",
    });
  });

  it("sends what was typed, and nothing when it can't be right", async () => {
    const { run, sent } = await companyLine([page("halden-bikes")]);

    await run("brand", "problems", "--page", "2", "--answered=false");

    expect(sent.at(-1)?.url).toBe("/v1/companies/halden-bikes/problems?answered=false&page=2");

    const before = sent.length;

    await expect(run("brand", "numbers", "--weeks", "7")).resolves.toMatchObject({ code: 2 });
    await expect(run("brand", "course")).resolves.toMatchObject({ code: 2 });
    await expect(run("brand", "approve", "1")).resolves.toMatchObject({ code: 2 });

    expect(sent).toHaveLength(before);
  });

  it("asks for the company that trains its people, never the page with the same name", async () => {
    const { run, sent } = await companyLine([page("marlow-coffee"), team("marlow-coffee")]);

    await run("team", "trainings");

    expect(sent.at(-1)?.url).toBe("/v1/companies/team-marlow-coffee/trainings");

    await run("team", "changes", "--team", "marlow-coffee");

    expect(sent.at(-1)?.url).toBe("/v1/companies/team-marlow-coffee/changes");
  });

  it("says where to start, in its own words, to somebody who only has a page", async () => {
    const { run } = await companyLine([page("marlow-coffee")]);

    await expect(run("team", "show")).resolves.toMatchObject({
      code: 1,
      error: "You're not in any company yet. Open one at https://teams.zoonk.com\n",
    });

    await expect(run("team", "problems")).resolves.toMatchObject({ code: 2 });
    await expect(run("brand", "trainings")).resolves.toMatchObject({ code: 2 });
  });

  it("sends a monthly limit as a number, and never reads a blank one as no limit", async () => {
    const { run, sent } = await companyLine([page("halden-bikes")]);

    await run("brand", "limit", "--limit-cents", "7500");

    expect(sent.at(-1)).toStrictEqual({
      body: '{"limitCents":7500}',
      method: "POST",
      url: "/v1/companies/halden-bikes/monthly-limit",
    });

    await run("brand", "limit", "--limit-cents", "0");

    expect(sent.at(-1)?.body).toBe('{"limitCents":0}');

    const before = sent.length;

    await expect(run("brand", "limit", "--limit-cents", "")).resolves.toMatchObject({
      code: 2,
      error: expect.stringContaining("--limit-cents takes a whole number"),
    });

    await expect(run("brand", "limit", "--limit-cents", "75.50")).resolves.toMatchObject({
      code: 2,
    });

    expect(sent).toHaveLength(before);
  });

  it("sends a picture to our storage without the person's login", async () => {
    const { gotLogin, home, run, sent } = await companyLine([page("halden-bikes")]);
    const file = join(home, "shot.png");
    writeFileSync(file, "a picture");

    await expect(run("brand", "upload", file)).resolves.toMatchObject({ code: 0 });

    const stored = sent.find(({ method }) => method === "PUT");
    const added = sent.at(-1);

    expect(stored).toMatchObject({ body: "a picture", url: "/store/shot.png" });
    expect(gotLogin).not.toContain("/store/shot.png");
    expect(added).toMatchObject({ url: "/v1/companies/halden-bikes/pictures" });
    expect(JSON.parse(added?.body ?? "")).toStrictEqual({ picture: "sources/shot.png" });

    await expect(run("brand", "upload", join(home, "fold.mp4"))).resolves.toMatchObject({
      code: 2,
    });
  });
});

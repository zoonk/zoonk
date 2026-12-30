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

/** The real command in its own process, logged in to an API that knows these companies. */
async function companyLine(slugs: string[]) {
  const sent: Sent[] = [];
  const home = mkdtempSync(join(tmpdir(), "zoonk-company-"));

  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));

    request.on("end", () => {
      const { method, url } = request;
      sent.push({ body: Buffer.concat(chunks).toString(), method, url });
      const companies = slugs.map((slug) => ({ slug }));
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify(url === "/v1/companies" ? { companies } : { ok: true }));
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
        env: { ...process.env, XDG_CONFIG_HOME: home, ZOONK_BRAND: "" },
      });

      const errors: Buffer[] = [];
      child.stderr.on("data", (chunk: Buffer) => errors.push(chunk));
      child.on("close", (code) => resolve({ code, error: Buffer.concat(errors).toString() }));
    });

  return { home, run, sent };
}

describe("zoonk brand", () => {
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it("asks which company instead of guessing one", async () => {
    const { home, run, sent } = await companyLine(["halden-bikes", "marlow-coffee"]);
    const file = join(home, "change.json");
    writeFileSync(file, JSON.stringify({ fixes: [] }));

    await expect(run("brand", "changes", "propose", file)).resolves.toMatchObject({
      code: 2,
      error: expect.stringContaining("halden-bikes, marlow-coffee"),
    });

    expect(sent.map(({ url }) => url)).toStrictEqual(["/v1/companies"]);

    await run("brand", "changes", "propose", file, "--brand", "marlow-coffee");

    expect(sent.at(-1)).toStrictEqual({
      body: '{"fixes":[]}',
      method: "POST",
      url: "/v1/companies/marlow-coffee/changes",
    });
  });

  it("sends what was typed, and nothing when it can't be right", async () => {
    const { run, sent } = await companyLine(["halden-bikes"]);

    await run("brand", "problems", "--page", "2", "--answered=false");

    expect(sent.at(-1)?.url).toBe("/v1/companies/halden-bikes/problems?answered=false&page=2");

    const before = sent.length;

    await expect(run("brand", "numbers", "--weeks", "7")).resolves.toMatchObject({ code: 2 });
    await expect(run("brand", "course")).resolves.toMatchObject({ code: 2 });
    await expect(run("brand", "approve", "1")).resolves.toMatchObject({ code: 2 });

    expect(sent).toHaveLength(before);
  });

  it("sends a monthly limit as a number, and never reads a blank one as no limit", async () => {
    const { run, sent } = await companyLine(["halden-bikes"]);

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
});

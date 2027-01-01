import { execFileSync } from "node:child_process";
import { X509Certificate, createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { request as forward } from "node:http";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SESSION_HINT, SESSION_HINT_COOKIE } from "@zoonk/auth/session-hint";
import { test as base } from "@zoonk/e2e/fixtures";

export { expect } from "@zoonk/e2e/fixtures";

const BAD_GATEWAY = 502;

/** What Chromium's `--ignore-certificate-errors-spki-list` knows a certificate by. */
function fingerprint(cert: Buffer) {
  const key = new X509Certificate(cert).publicKey.export({ format: "der", type: "spki" });
  return createHash("sha256").update(key).digest("base64");
}

function createCertificate() {
  const directory = mkdtempSync(join(tmpdir(), "zoonk-sites-"));

  try {
    execFileSync(
      "openssl",
      "req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=sites -keyout key.pem -out cert.pem".split(
        " ",
      ),
      { cwd: directory, stdio: "ignore" },
    );

    return {
      cert: readFileSync(join(directory, "cert.pem")),
      key: readFileSync(join(directory, "key.pem")),
    };
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
}

/** Ends HTTPS for every company's address, as Vercel does, and passes the request on with its own host. */
async function startEdge(target: string) {
  const { hostname, port } = new URL(target);

  const certificate = createCertificate();

  const server = createServer(certificate, (incoming, outgoing) => {
    const upstream = forward(
      {
        headers: { ...incoming.headers, "x-forwarded-proto": "https" },
        hostname,
        method: incoming.method,
        path: incoming.url,
        port,
      },
      (response) => {
        outgoing.writeHead(response.statusCode ?? BAD_GATEWAY, response.headers);
        response.pipe(outgoing);
      },
    );

    upstream.on("error", () => outgoing.destroy());
    outgoing.on("close", () => upstream.destroy());
    incoming.pipe(upstream);
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("The company sites' HTTPS server has no port.");
  }

  return {
    close: () => {
      server.closeAllConnections();
      server.close();
    },
    launchArgs: [
      `--host-resolver-rules=MAP * 127.0.0.1:${address.port}`,
      // Playwright's `ignoreHTTPSErrors` instead makes Chromium fail some requests with
      // ERR_TOO_MANY_RETRIES, and a page whose stylesheet fails reports React error 419.
      `--ignore-certificate-errors-spki-list=${fingerprint(certificate.cert)}`,
    ],
  };
}

/** Opens a company's address signed in with `cookie`, on the real host over HTTPS. */
export type VisitSite = (visit: { cookie: string; host: string }) => Promise<string>;

export const test = base.extend<{ visitSite: VisitSite }, { edgeArgs: string[] }>({
  edgeArgs: [
    // oxlint-disable-next-line eslint/no-empty-pattern -- Playwright requires destructuring pattern
    async ({}, use) => {
      const edge = await startEdge(process.env.E2E_BASE_URL ?? "");
      await use(edge.launchArgs);
      edge.close();
    },
    { scope: "worker" },
  ],
  launchOptions: [
    async ({ edgeArgs, launchOptions }, use) => {
      await use({ ...launchOptions, args: [...(launchOptions.args ?? []), ...edgeArgs] });
    },
    { scope: "worker" },
  ],
  visitSite: async ({ context }, use) => {
    await use(async ({ cookie, host }) => {
      const url = `https://${host}`;

      const cookies = cookie
        .split("; ")
        .filter((entry) => !entry.startsWith(`${SESSION_HINT_COOKIE}=`))
        .map((entry) => {
          const index = entry.indexOf("=");
          const [name, value] = [entry.slice(0, index), entry.slice(index + 1)];
          return { httpOnly: true, name, secure: true, url, value };
        });

      const hint = { name: SESSION_HINT_COOKIE, secure: true, url, value: SESSION_HINT };
      await context.addCookies([...cookies, hint]);

      return url;
    });
  },
});

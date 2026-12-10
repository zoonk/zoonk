import {
  type KeyObject,
  X509Certificate,
  createPublicKey,
  generateKeyPairSync,
  randomBytes,
  randomInt,
  sign,
} from "node:crypto";
import { type Server as HttpServer, createServer as createHttpServer } from "node:http";
import { type Server as HttpsServer, createServer as createHttpsServer } from "node:https";
import { type AddressInfo, type LookupFunction } from "node:net";
import {
  type SecureContext,
  createSecureContext,
  getCACertificates,
  setDefaultCACertificates,
} from "node:tls";
import { MS_PER_DAY, MS_PER_HOUR } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { fetch } from "undici";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCompletingChain, isMissingIssuerError } from "./issuer-certificates";

const { fetch: realFetch } = await vi.importActual<{ fetch: typeof fetch }>("undici");

const OID = {
  authorityInfoAccess: "1.3.6.1.5.5.7.1.1",
  basicConstraints: "2.5.29.19",
  caIssuers: "1.3.6.1.5.5.7.48.2",
  commonName: "2.5.4.3",
  ecdsaWithSha256: "1.2.840.10045.4.3.2",
  subjectAltName: "2.5.29.17",
};

/** DER tag bytes from X.690. */
const TAG = {
  bitString: 3,
  boolean: 1,
  dnsName: 130,
  extensions: 163,
  integer: 2,
  octetString: 4,
  oid: 6,
  sequence: 48,
  set: 49,
  uri: 134,
  utcTime: 23,
  utf8String: 12,
  version: 160,
};

const TRUE = 255;

type PublishedFile = { body?: Buffer | string; location?: string; onServe?: () => void };

type TestCertificate = { certificate: X509Certificate; key: KeyObject; name: string; pem: string };

function inBase(value: number, base: number): number[] {
  return value < base ? [value] : [...inBase(Math.floor(value / base), base), value % base];
}

function der(tag: number, ...contents: Buffer[]): Buffer {
  const body = Buffer.concat(contents);
  const size = inBase(body.length, 256);
  const length = body.length < 0x80 ? [body.length] : [0x80 + size.length, ...size];

  return Buffer.concat([Buffer.from([tag, ...length]), body]);
}

function sequence(...items: Buffer[]): Buffer {
  return der(TAG.sequence, ...items);
}

function oid(dotted: string): Buffer {
  const [first = 0, second = 0, ...rest] = dotted.split(".").map(Number);

  const arcs = rest.flatMap((arc) => {
    const digits = inBase(arc, 128);
    return digits.map((digit, index) => (index < digits.length - 1 ? digit + 0x80 : digit));
  });

  return der(TAG.oid, Buffer.from([first * 40 + second, ...arcs]));
}

function distinguishedName(commonName: string): Buffer {
  return sequence(
    der(TAG.set, sequence(oid(OID.commonName), der(TAG.utf8String, Buffer.from(commonName)))),
  );
}

function utcTime(time: number): Buffer {
  const text = `${new Date(time).toISOString().replaceAll(/[-:T]/gu, "").slice(2, 14)}Z`;
  return der(TAG.utcTime, Buffer.from(text));
}

function extension({ critical, id, value }: { critical?: boolean; id: string; value: Buffer }) {
  const flag = critical ? [der(TAG.boolean, Buffer.from([TRUE]))] : [];
  return sequence(oid(id), ...flag, der(TAG.octetString, value));
}

function issueCertificate({
  ca,
  dnsName,
  issuer,
  issuerUrl,
  key,
  name,
}: {
  ca: boolean;
  dnsName?: string;
  issuer?: TestCertificate;
  issuerUrl?: string;
  key?: KeyObject;
  name: string;
}): TestCertificate {
  const privateKey = key ?? generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey;
  const algorithm = sequence(oid(OID.ecdsaWithSha256));
  // The native TLS verifier uses the real clock even when Vitest moves Date.
  const now = vi.getRealSystemTime();

  const extensions = [
    extension({
      critical: true,
      id: OID.basicConstraints,
      value: ca ? sequence(der(TAG.boolean, Buffer.from([TRUE]))) : sequence(),
    }),
    dnsName &&
      extension({
        id: OID.subjectAltName,
        value: sequence(der(TAG.dnsName, Buffer.from(dnsName))),
      }),
    issuerUrl &&
      extension({
        id: OID.authorityInfoAccess,
        value: sequence(sequence(oid(OID.caIssuers), der(TAG.uri, Buffer.from(issuerUrl)))),
      }),
  ].filter((item) => Buffer.isBuffer(item));

  const signed = sequence(
    der(TAG.version, der(TAG.integer, Buffer.from([2]))),
    der(TAG.integer, Buffer.from([0x40 + randomInt(0x40), ...randomBytes(7)])),
    algorithm,
    distinguishedName(issuer?.name ?? name),
    sequence(utcTime(now - MS_PER_HOUR), utcTime(now + MS_PER_DAY)),
    distinguishedName(name),
    createPublicKey(privateKey).export({ format: "der", type: "spki" }),
    der(TAG.extensions, sequence(...extensions)),
  );

  const signature = sign("sha256", signed, { dsaEncoding: "der", key: issuer?.key ?? privateKey });

  const certificate = new X509Certificate(
    sequence(signed, algorithm, der(TAG.bitString, Buffer.from([0]), signature)),
  );

  return { certificate, key: privateKey, name, pem: certificate.toString() };
}

const lookup: LookupFunction = (_hostname, options, callback) => {
  if (options.all) {
    callback(null, [{ address: "127.0.0.1", family: 4 }]);
    return;
  }

  callback(null, "127.0.0.1", 4);
};

function listen(server: HttpServer | HttpsServer): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port));
  });
}

function close(server: HttpServer | HttpsServer): Promise<void> {
  return new Promise((resolve) => {
    server.closeAllConnections();
    server.close(() => resolve());
  });
}

describe(fetchCompletingChain, () => {
  const headers = { "user-agent": "ZoonkBot test" };
  const published = new Map<string, PublishedFile>();
  const downloads: string[] = [];
  const leafContexts = new Map<string, SecureContext>();

  let originalAuthorities: string[];
  let root: TestCertificate;
  let intermediate: TestCertificate;
  let untrustedIntermediate: TestCertificate;
  let caServer: HttpServer;
  let caPort: number;
  let documentServer: HttpsServer;
  let documentPort: number;

  function issueLeaf({
    dnsName,
    issuer = intermediate,
    issuerPath,
  }: {
    dnsName: string;
    issuer?: TestCertificate;
    issuerPath?: string;
  }): TestCertificate {
    const issuerUrl = issuerPath && `http://ca.example.com:${caPort}${issuerPath}`;
    return issueCertificate({ ca: false, dnsName, issuer, issuerUrl, name: dnsName });
  }

  function serveLeaf({ host, leaf }: { host: string; leaf: TestCertificate }): string {
    const key = leaf.key.export({ format: "pem", type: "pkcs8" });
    leafContexts.set(host, createSecureContext({ cert: leaf.pem, key }));
    return `https://${host}:${documentPort}/edital`;
  }

  function fetchLeafOnly(url: string) {
    return fetchCompletingChain({ headers, lookup, signal: AbortSignal.timeout(5000), url });
  }

  beforeAll(async () => {
    originalAuthorities = getCACertificates("default");
    root = issueCertificate({ ca: true, name: "Test Root" });
    intermediate = issueCertificate({ ca: true, issuer: root, name: "Test Intermediate" });

    const untrustedRoot = issueCertificate({ ca: true, name: "Untrusted Root" });

    untrustedIntermediate = issueCertificate({
      ca: true,
      issuer: untrustedRoot,
      name: "Untrusted Intermediate",
    });

    setDefaultCACertificates([...originalAuthorities, root.pem]);

    caServer = createHttpServer((request, response) => {
      const file = published.get(request.url ?? "");
      downloads.push(request.url ?? "");
      file?.onServe?.();

      if (file?.location) {
        response.writeHead(302, { location: file.location }).end();
        return;
      }

      response.writeHead(file?.body ? 200 : 404, { "content-type": "application/pkix-cert" });
      response.end(file?.body);
    });

    const fallbackLeaf = issueCertificate({ ca: false, issuer: intermediate, name: "127.0.0.1" });

    documentServer = createHttpsServer(
      {
        SNICallback: (host, callback) => callback(null, leafContexts.get(host)),
        cert: fallbackLeaf.pem,
        key: fallbackLeaf.key.export({ format: "pem", type: "pkcs8" }),
      },
      (request, response) => response.end(`Edital for ${request.headers["user-agent"]}`),
    );

    [caPort, documentPort] = await Promise.all([listen(caServer), listen(documentServer)]);
  });

  beforeEach(() => {
    vi.mocked(fetch).mockImplementation(realFetch);
  });

  afterAll(async () => {
    setDefaultCACertificates(originalAuthorities);
    await Promise.all([close(caServer), close(documentServer)]);
  });

  it("recognizes the error fetch reports for a server that sends only its own certificate", async () => {
    const { error } = await safeAsync(() => realFetch(`https://127.0.0.1:${documentPort}/edital`));

    const otherFailure = new TypeError("fetch failed", { cause: new Error("ECONNRESET") });

    expect(isMissingIssuerError(error)).toBe(true);
    expect(isMissingIssuerError(otherFailure)).toBe(false);
  });

  it.each([
    { format: "DER", toFile: (certificate: TestCertificate) => certificate.certificate.raw },
    { format: "PEM", toFile: (certificate: TestCertificate) => certificate.pem },
  ])("completes the chain with the issuer published as $format", async ({ format, toFile }) => {
    const host = `${format.toLowerCase()}.example.com`;
    published.set(`/${host}.crt`, { body: toFile(intermediate) });
    const url = serveLeaf({ host, leaf: issueLeaf({ dnsName: host, issuerPath: `/${host}.crt` }) });

    const response = await fetchLeafOnly(url);

    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe("Edital for ZoonkBot test");
  });

  it("completes a chain missing two certificates", async () => {
    const lowerIntermediate = issueCertificate({
      ca: true,
      issuer: intermediate,
      issuerUrl: `http://ca.example.com:${caPort}/two-hops-upper.crt`,
      name: "Test Lower Intermediate",
    });

    published.set("/two-hops-upper.crt", { body: intermediate.certificate.raw });
    published.set("/two-hops-lower.crt", { body: lowerIntermediate.certificate.raw });

    const leaf = issueLeaf({
      dnsName: "two-hops.example.com",
      issuer: lowerIntermediate,
      issuerPath: "/two-hops-lower.crt",
    });

    const response = await fetchLeafOnly(serveLeaf({ host: "two-hops.example.com", leaf }));

    expect(response.status).toBe(200);
  });

  it("doesn't start once the caller's deadline has passed", async () => {
    published.set("/late.crt", { body: intermediate.certificate.raw });

    const url = serveLeaf({
      host: "late.example.com",
      leaf: issueLeaf({ dnsName: "late.example.com", issuerPath: "/late.crt" }),
    });

    await expect(
      fetchCompletingChain({
        headers,
        lookup,
        signal: AbortSignal.abort(new Error("deadline")),
        url,
      }),
    ).rejects.toThrow("aborted");

    expect(downloads).not.toContain("/late.crt");
  });

  it("stops downloading issuers once the caller's deadline passes", async () => {
    const deadline = new AbortController();

    const lowerIntermediate = issueCertificate({
      ca: true,
      issuer: intermediate,
      issuerUrl: `http://ca.example.com:${caPort}/deadline-upper.crt`,
      name: "Deadline Lower Intermediate",
    });

    published.set("/deadline-upper.crt", { body: intermediate.certificate.raw });

    published.set("/deadline-lower.crt", {
      body: lowerIntermediate.certificate.raw,
      onServe: () => deadline.abort(new Error("deadline")),
    });

    const leaf = issueLeaf({
      dnsName: "deadline.example.com",
      issuer: lowerIntermediate,
      issuerPath: "/deadline-lower.crt",
    });

    const url = serveLeaf({ host: "deadline.example.com", leaf });

    await expect(
      fetchCompletingChain({ headers, lookup, signal: deadline.signal, url }),
    ).rejects.toThrow("deadline");

    expect(downloads).toContain("/deadline-lower.crt");
    expect(downloads).not.toContain("/deadline-upper.crt");
  });

  it.each([
    {
      problem: "issuers that climb to a root that isn't trusted",
      signer: () => {
        const untrustedRoot = issueCertificate({ ca: true, name: "Other Root" });
        published.set("/Other-Root.crt", { body: untrustedRoot.certificate.raw });

        return issueCertificate({
          ca: true,
          issuer: untrustedRoot,
          issuerUrl: `http://ca.example.com:${caPort}/Other-Root.crt`,
          name: "Other Intermediate",
        });
      },
    },
    {
      problem: "a self-signed issuer that isn't a trusted root",
      signer: () => issueCertificate({ ca: true, name: "Self-Made Root" }),
    },
  ])("refuses $problem, so it can't become a trusted root", async ({ signer }) => {
    const issuer = signer();
    const path = `/${issuer.name.replaceAll(" ", "-")}.crt`;
    published.set(path, { body: issuer.certificate.raw });

    const host = `${issuer.name.replaceAll(" ", "-").toLowerCase()}.example.com`;
    const leaf = issueLeaf({ dnsName: host, issuer, issuerPath: path });

    await expect(fetchLeafOnly(serveLeaf({ host, leaf }))).rejects.toThrow(
      "don't lead to a trusted root",
    );

    expect(downloads).toContain(path);
  });

  it("stops following issuers that name each other", async () => {
    const keyA = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey;
    const keyB = generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey;

    const cycleA = issueCertificate({
      ca: true,
      issuer: { ...intermediate, key: keyB, name: "Cycle B" },
      issuerUrl: `http://ca.example.com:${caPort}/cycle-B.crt`,
      key: keyA,
      name: "Cycle A",
    });

    const cycleB = issueCertificate({
      ca: true,
      issuer: { ...intermediate, key: keyA, name: "Cycle A" },
      issuerUrl: `http://ca.example.com:${caPort}/cycle-A.crt`,
      key: keyB,
      name: "Cycle B",
    });

    published.set("/cycle-A.crt", { body: cycleA.certificate.raw });
    published.set("/cycle-B.crt", { body: cycleB.certificate.raw });

    const leaf = issueLeaf({
      dnsName: "cycle.example.com",
      issuer: cycleA,
      issuerPath: "/cycle-A.crt",
    });

    const downloadsBefore = downloads.length;

    await expect(fetchLeafOnly(serveLeaf({ host: "cycle.example.com", leaf }))).rejects.toThrow(
      "don't lead to a trusted root",
    );

    expect(downloads.length - downloadsBefore).toBe(3);
  });

  it("still checks the host name", async () => {
    published.set("/other-host.crt", { body: intermediate.certificate.raw });
    const leaf = issueLeaf({ dnsName: "other.example.com", issuerPath: "/other-host.crt" });
    const url = serveLeaf({ host: "mismatch.example.com", leaf });

    await expect(fetchLeafOnly(url)).rejects.toMatchObject({
      cause: { code: "ERR_TLS_CERT_ALTNAME_INVALID" },
    });
  });

  it("refuses a server whose name resolves to a private address before reading its certificate", async () => {
    const url = `https://localhost:${documentPort}/edital`;

    await expect(
      fetchCompletingChain({ headers, signal: AbortSignal.timeout(5000), url }),
    ).rejects.toThrow("Refusing to connect to localhost");
  });

  it("refuses an issuer at a private address", async () => {
    published.set("/private.crt", { body: intermediate.certificate.raw });

    const leaf = issueCertificate({
      ca: false,
      dnsName: "private.example.com",
      issuer: intermediate,
      issuerUrl: `http://127.0.0.1:${caPort}/private.crt`,
      name: "private.example.com",
    });

    const url = serveLeaf({ host: "private.example.com", leaf });

    await expect(fetchLeafOnly(url)).rejects.toThrow("Refusing to fetch a certificate");
    expect(downloads).not.toContain("/private.crt");
  });

  it.each([
    { error: "larger than", file: () => ({ body: Buffer.alloc(64 * 1024) }), problem: "oversized" },
    {
      error: "isn't the authority",
      file: () => ({
        body: issueCertificate({
          ca: false,
          issuer: root,
          key: intermediate.key,
          name: intermediate.name,
        }).certificate.raw,
      }),
      problem: "not-a-ca",
    },
    {
      error: "isn't the authority",
      file: () => ({ body: untrustedIntermediate.certificate.raw }),
      problem: "another-issuer",
    },
    {
      error: "status 302",
      file: () => ({ location: `http://127.0.0.1:${caPort}/redirect-target.crt` }),
      problem: "redirect",
    },
  ])("refuses an issuer download that is $problem", async ({ error, file, problem }) => {
    published.set(`/redirect-target.crt`, { body: intermediate.certificate.raw });
    published.set(`/${problem}.crt`, file());

    const host = `${problem}.example.com`;

    const url = serveLeaf({
      host,
      leaf: issueLeaf({ dnsName: host, issuerPath: `/${problem}.crt` }),
    });

    await expect(fetchLeafOnly(url)).rejects.toThrow(error);
    expect(downloads).not.toContain("/redirect-target.crt");
  });
});

import { X509Certificate } from "node:crypto";
import { type LookupFunction } from "node:net";
import { addAbortSignal } from "node:stream";
import { connect } from "node:tls";
import { Agent, type Response, fetch } from "undici";
import { documentIdleTimeouts, isPublicUrl, publicLookup } from "./public-url";
import { readLimitedBody } from "./read-limited-body";
import { trustedRootsFor } from "./trusted-roots";

const MISSING_ISSUER_CODE = "UNABLE_TO_VERIFY_LEAF_SIGNATURE";
const CA_ISSUERS_PREFIX = "CA Issuers - URI:";
const HTTPS_PORT = 443;
const WEB_URL_PATTERN = /^https?:/iu;
const ISSUER_TIMEOUT_MS = 10_000;
const MAX_ISSUER_BYTES = 32_768;
/** Let's Encrypt's newer chains are missing two certificates when a server sends only its own. */
const MAX_ISSUER_DOWNLOADS = 3;

type ChainRequest = {
  headers: Record<string, string>;
  lookup?: LookupFunction;
  signal: AbortSignal;
  url: string;
};

function errorCode(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

export function isMissingIssuerError(error: unknown): boolean {
  return errorCode(error instanceof Error ? error.cause : undefined) === MISSING_ISSUER_CODE;
}

/** This unverified connection must send no application data; it only discovers the issuer certificate. */
function readServerCertificate({
  lookup,
  signal,
  url,
}: {
  lookup: LookupFunction;
  signal: AbortSignal;
  url: URL;
}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const socket = connect({
      host: url.hostname,
      lookup,
      port: Number(url.port || HTTPS_PORT),
      rejectUnauthorized: false,
      servername: url.hostname,
      timeout: ISSUER_TIMEOUT_MS,
    });

    addAbortSignal(signal, socket);

    socket.once("secureConnect", () => {
      const { raw } = socket.getPeerCertificate();
      socket.destroy();
      resolve(raw);
    });

    socket.once("timeout", () => {
      socket.destroy(new Error(`Timed out reading the certificate of ${url.hostname}`));
    });

    socket.on("error", reject);
  });
}

/** Node writes a value holding a separator as a JSON string, so it can't pass for two values. */
function readInfoAccessValue(value: string): string {
  return value.startsWith('"') ? String(JSON.parse(value)) : value;
}

function getIssuerUrl(certificate: X509Certificate): string | undefined {
  return (certificate.infoAccess ?? "")
    .split("\n")
    .filter((line) => line.startsWith(CA_ISSUERS_PREFIX))
    .map((line) => readInfoAccessValue(line.slice(CA_ISSUERS_PREFIX.length)))
    .find((value) => WEB_URL_PATTERN.test(value));
}

function parseCertificate({ bytes, url }: { bytes: Uint8Array; url: string }): X509Certificate {
  try {
    return new X509Certificate(bytes);
  } catch (error) {
    throw new Error(`The file at ${url} isn't a certificate.`, { cause: error });
  }
}

async function downloadCertificate({
  headers,
  lookup,
  signal,
  url,
}: {
  headers: Record<string, string>;
  lookup: LookupFunction;
  signal: AbortSignal;
  url: string;
}): Promise<X509Certificate> {
  const response = await fetch(url, {
    dispatcher: new Agent({ connect: { lookup } }),
    headers,
    redirect: "manual",
    signal: AbortSignal.any([signal, AbortSignal.timeout(ISSUER_TIMEOUT_MS)]),
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Downloading the certificate at ${url} failed with status ${response.status}`);
  }

  const bytes = await readLimitedBody({ maxBytes: MAX_ISSUER_BYTES, response });

  return parseCertificate({ bytes, url });
}

function isIssuerOf({
  certificate,
  issuer,
}: {
  certificate: X509Certificate;
  issuer: X509Certificate;
}): boolean {
  return issuer.ca && certificate.checkIssued(issuer) && certificate.verify(issuer.publicKey);
}

/** The server controls the issuer URL, so downloads require public-address, redirect, size and time restrictions. */
async function downloadIssuer({
  certificate,
  headers,
  hostname,
  lookup,
  signal,
}: {
  certificate: X509Certificate;
  headers: Record<string, string>;
  hostname: string;
  lookup: LookupFunction;
  signal: AbortSignal;
}): Promise<X509Certificate> {
  const url = getIssuerUrl(certificate);

  if (!url) {
    throw new Error(
      `A certificate in ${hostname}'s chain doesn't say where its issuer is published.`,
    );
  }

  if (!URL.canParse(url) || !isPublicUrl(new URL(url))) {
    throw new Error(`Refusing to fetch a certificate from a non-public address: ${url}`);
  }

  const issuer = await downloadCertificate({ headers, lookup, signal, url });

  if (!isIssuerOf({ certificate, issuer })) {
    throw new Error(`The certificate at ${url} isn't the authority that issued the one before it.`);
  }

  return issuer;
}

/**
 * Anything in the `ca` option becomes a trust anchor, so the issuers a server names are used only once
 * the last one is signed by a trusted root: then they add no trust that root doesn't already give.
 */
async function findIssuersUpToRoot({
  certificate,
  downloadsLeft = MAX_ISSUER_DOWNLOADS,
  headers,
  hostname,
  lookup,
  roots,
  signal,
}: {
  certificate: X509Certificate;
  downloadsLeft?: number;
  headers: Record<string, string>;
  hostname: string;
  lookup: LookupFunction;
  roots: X509Certificate[];
  signal: AbortSignal;
}): Promise<X509Certificate[]> {
  const issuer = await downloadIssuer({ certificate, headers, hostname, lookup, signal });

  if (roots.some((root) => isIssuerOf({ certificate: issuer, issuer: root }))) {
    return [issuer];
  }

  if (downloadsLeft === 1 || issuer.checkIssued(issuer)) {
    throw new Error(`The certificates ${hostname} names don't lead to a trusted root.`);
  }

  const above = await findIssuersUpToRoot({
    certificate: issuer,
    downloadsLeft: downloadsLeft - 1,
    headers,
    hostname,
    lookup,
    roots,
    signal,
  });

  return [issuer, ...above];
}

/** Adds only missing intermediates that lead to a trusted root; hostname verification remains required. */
export async function fetchCompletingChain({
  headers,
  lookup = publicLookup,
  signal,
  url,
}: ChainRequest): Promise<Response> {
  const target = new URL(url);
  const trustedRoots = trustedRootsFor(target.hostname);
  const leaf = new X509Certificate(await readServerCertificate({ lookup, signal, url: target }));

  const issuers = await findIssuersUpToRoot({
    certificate: leaf,
    headers,
    hostname: target.hostname,
    lookup,
    roots: trustedRoots.map((pem) => new X509Certificate(pem)),
    signal,
  });

  const ca = [...trustedRoots, ...issuers.map((issuer) => issuer.toString())];

  return fetch(url, {
    dispatcher: new Agent({ ...documentIdleTimeouts, connect: { ca, lookup } }),
    headers,
    redirect: "manual",
    signal,
  });
}

import "server-only";
import { z } from "zod";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { hasTxt } from "../pages/proofs";

const TIMEOUT = 5000;
const MISSING = 404;
const WAITING = 400;

const projectDomain = z.object({
  name: z.string(),
  verification: z
    .array(z.object({ domain: z.string(), type: z.string(), value: z.string() }))
    .optional(),
  verified: z.boolean(),
});

const config = z.object({
  misconfigured: z.boolean(),
  recommendedCNAME: z.array(z.object({ rank: z.number(), value: z.string() })),
  recommendedIPv4: z.array(z.object({ rank: z.number(), value: z.array(z.string()) })),
});

function connection() {
  const {
    BRAND_DOMAINS_TOKEN: token,
    VERCEL_PROJECT_ID_SITES: project,
    VERCEL_ORG_ID: team,
  } = process.env;

  if (!project || !token || !team) {
    throw new Error("Missing Sites project, team or domain token");
  }

  return { project: encodeURIComponent(project), team, token };
}

async function request(path: string, method = "GET", name?: string) {
  const { team, token } = connection();
  const url = new URL(path, "https://api.vercel.com");
  url.searchParams.set("teamId", team);

  const response = await fetch(url, {
    body: name ? JSON.stringify({ name }) : undefined,
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    method,
    signal: AbortSignal.timeout(TIMEOUT),
  });

  if (response.status === MISSING && method !== "POST") {
    return null;
  }

  if (response.status === WAITING && path.endsWith("/verify")) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Domain provider returned ${response.status}`);
  }

  return method === "DELETE" ? null : (response.json() as Promise<unknown>);
}

function projectPath(hostname: string) {
  return `/v9/projects/${connection().project}/domains/${hostname}`;
}

export async function detach(hostname: string) {
  await request(projectPath(hostname), "DELETE");
}

async function readProvider(hostname: string, mode: "add" | "check" | "show") {
  const path = projectPath(hostname);
  const current = await request(path);

  if (!current && mode !== "add") {
    return null;
  }

  const row = projectDomain.parse(
    current ?? (await request(`/v10/projects/${connection().project}/domains`, "POST", hostname)),
  );

  if (row.name !== hostname) {
    throw new Error("Domain mismatch");
  }

  if (row.verified || mode === "show") {
    return row;
  }

  const txt = row.verification?.find((item) => item.type === "TXT");

  if (!txt || !(await hasTxt({ name: txt.domain, value: txt.value }))) {
    return row;
  }

  const confirmed = await request(`${path}/verify`, "POST");
  return confirmed ? projectDomain.parse(confirmed) : row;
}

export async function inspectDomain(hostname: string, mode: "add" | "check" | "show") {
  const domain = await readProvider(hostname, mode);

  if (!domain) {
    return { live: false, records: [] };
  }

  const dns = config.parse(
    await request(
      `/v6/domains/${hostname}/config?projectIdOrName=${connection().project}&strict=true`,
    ),
  );

  const apex = toRegistrableDomain(hostname) === hostname;

  const value = apex
    ? dns.recommendedIPv4.find((record) => record.rank === 1)?.value[0]
    : dns.recommendedCNAME.find((record) => record.rank === 1)?.value;

  const records = (domain.verification ?? []).map((record) => ({
    name: record.domain,
    type: record.type,
    value: record.value,
  }));

  if (value) {
    records.push({ name: hostname, type: apex ? "A" : "CNAME", value });
  }

  return { live: domain.verified && !dns.misconfigured, records };
}

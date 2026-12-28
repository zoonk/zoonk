import "server-only";
import { z } from "zod";
import { hasTxt } from "../brands/pages/proofs";
import { toRegistrableDomain } from "../library/products/registrable-domain";
import { type DomainApp } from "./owner";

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

/** Each project's token reaches that project alone. */
function connection(app: DomainApp) {
  const {
    BRAND_DOMAINS_TOKEN,
    PEOPLE_DOMAINS_TOKEN,
    VERCEL_ORG_ID: team,
    VERCEL_PROJECT_ID_PEOPLE,
    VERCEL_PROJECT_ID_SITES,
  } = process.env;

  const { project, token } = {
    people: { project: VERCEL_PROJECT_ID_PEOPLE, token: PEOPLE_DOMAINS_TOKEN },
    sites: { project: VERCEL_PROJECT_ID_SITES, token: BRAND_DOMAINS_TOKEN },
  }[app];

  if (!project || !token || !team) {
    throw new Error(`Missing the ${app} project, its team or its domain token`);
  }

  return { project: encodeURIComponent(project), team, token };
}

async function request({
  app,
  method = "GET",
  name,
  path,
}: {
  app: DomainApp;
  method?: "DELETE" | "GET" | "POST";
  name?: string;
  path: string;
}) {
  const { team, token } = connection(app);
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

type Address = { app: DomainApp; hostname: string };

/** `add` attaches it when it isn't yet, `check` also asks to verify it, and `show` only reads. */
type Mode = "add" | "check" | "show";

function projectPath({ app, hostname }: Address) {
  return `/v9/projects/${connection(app).project}/domains/${hostname}`;
}

export async function detach(address: Address) {
  await request({ app: address.app, method: "DELETE", path: projectPath(address) });
}

async function readProvider({ mode, ...address }: Address & { mode: Mode }) {
  const { app, hostname } = address;
  const path = projectPath(address);
  const current = await request({ app, path });

  if (!current && mode !== "add") {
    return null;
  }

  const row = projectDomain.parse(
    current ??
      (await request({
        app,
        method: "POST",
        name: hostname,
        path: `/v10/projects/${connection(app).project}/domains`,
      })),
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

  const confirmed = await request({ app, method: "POST", path: `${path}/verify` });
  return confirmed ? projectDomain.parse(confirmed) : row;
}

export async function inspectDomain(input: Address & { mode: Mode }) {
  const { app, hostname } = input;
  const domain = await readProvider(input);

  if (!domain) {
    return { live: false, records: [] };
  }

  const dns = config.parse(
    await request({
      app,
      path: `/v6/domains/${hostname}/config?projectIdOrName=${connection(app).project}&strict=true`,
    }),
  );

  const apex = toRegistrableDomain(hostname) === hostname;

  const value = apex
    ? dns.recommendedIPv4.find((record) => record.rank === 1)?.value[0]
    : dns.recommendedCNAME.find((record) => record.rank === 1)?.value;

  const records = (domain.verification ?? []).map((record) => ({
    isDone: domain.verified,
    name: record.domain,
    type: record.type,
    value: record.value,
  }));

  if (value) {
    records.push({ isDone: !dns.misconfigured, name: hostname, type: apex ? "A" : "CNAME", value });
  }

  return { live: domain.verified && !dns.misconfigured, records };
}

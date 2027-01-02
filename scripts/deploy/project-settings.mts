import { z } from "zod";
import { vercel } from "./api.mts";
import { PROJECTS } from "./config.mts";

type Project = (typeof PROJECTS)[number];
type App = Project["app"];
type Target = "production" | "staging";

/**
 * What the code can't run without and this folder doesn't send. A setting that only an existing app
 * reads isn't here: it was there for the last release.
 */
const SETTINGS: { apps: readonly App[]; names: readonly string[]; onlyProduction?: boolean }[] = [
  {
    apps: ["admin", "api", "main", "schools", "sites", "teams"],
    names: [
      "APP_CACHE_SECRET",
      "APP_FOLLOW_UP_SECRET",
      "BETTER_AUTH_SECRET",
      "BLOB_STORE_ID",
      "MAILER_API_KEY",
      "PRIVATE_BLOB_STORE_ID",
    ],
  },
  { apps: ["people"], names: ["APP_CACHE_SECRET"] },
  // Sites asks the API for what needs Stripe, so a key that moves money stays out of it.
  { apps: ["admin", "api", "main", "schools"], names: ["STRIPE_SECRET_KEY"] },
  { apps: ["api", "brands"], names: ["BRAND_PAGES_SECRET"] },
  // Teams starts practice calls and the API ends the ones nobody hung up.
  { apps: ["api", "teams"], names: ["OPENAI_API_KEY"], onlyProduction: true },
  {
    apps: ["api", "main", "sites"],
    names: [
      "AZURE_SPEECH_KEY",
      "AZURE_SPEECH_REGION",
      "BRAND_DOMAINS_TOKEN",
      // Without it an app says live calls are paused.
      "GOOGLE_GENERATIVE_AI_API_KEY",
      "VERCEL_ORG_ID",
      "VERCEL_PROJECT_ID_SITES",
    ],
    onlyProduction: true,
  },
  // A person connects their own domain on Main, and the API's daily sweep checks it.
  {
    apps: ["api", "main"],
    names: ["PEOPLE_DOMAINS_TOKEN", "VERCEL_PROJECT_ID_PEOPLE"],
    onlyProduction: true,
  },
  {
    apps: ["api", "brands", "main", "people", "schools", "sites", "teams"],
    names: ["NEXT_PUBLIC_SENTRY_DSN", "SENTRY_AUTH_TOKEN"],
    onlyProduction: true,
  },
];

const targetSchema = z.union([z.string(), z.array(z.string())]).nullish();

const ownSchema = z.object({
  envs: z.array(
    z.object({
      customEnvironmentIds: z.array(z.string()).nullish(),
      key: z.string(),
      target: targetSchema,
    }),
  ),
});

const sharedSchema = z.object({
  data: z.array(
    z.object({
      applyToAllCustomEnvironments: z.boolean().nullish(),
      customEnvironmentIds: z.array(z.string()).nullish(),
      key: z.string(),
      target: targetSchema,
    }),
  ),
  pagination: z.object({ next: z.number().nullish() }).nullish(),
});

const projectSchema = z.object({
  customEnvironments: z.array(z.object({ id: z.string(), slug: z.string() })).nullish(),
});

const domainsSchema = z.object({ domains: z.array(z.object({ name: z.string() })) });

async function listShared(
  projectId: string,
  until?: number,
): Promise<z.infer<typeof sharedSchema>["data"]> {
  const { data, pagination } = sharedSchema.parse(
    await vercel({ path: "/v1/env", query: { projectId, ...(until && { until: String(until) }) } }),
  );

  return pagination?.next ? [...data, ...(await listShared(projectId, pagination.next))] : data;
}

async function findMissing(project: Project, target: Target): Promise<string[]> {
  const path = `/v9/projects/${project.id}`;

  const [own, shared, { customEnvironments }, { domains }] = await Promise.all([
    vercel({ path: `/v10/projects/${project.id}/env` }).then((data) => ownSchema.parse(data).envs),
    listShared(project.id),
    vercel({ path }).then((data) => projectSchema.parse(data)),
    vercel({ path: `${path}/domains`, query: { limit: "100" } }).then((data) =>
      domainsSchema.parse(data),
    ),
  ]);

  const staging = customEnvironments?.find(({ slug }) => slug === "staging")?.id;

  const set = new Set(
    target === "production"
      ? [...own, ...shared]
          .filter((item) => item.target?.includes("production"))
          .map(({ key }) => key)
      : [
          ...own.filter((item) => staging && item.customEnvironmentIds?.includes(staging)),
          ...shared.filter(
            (item) =>
              item.applyToAllCustomEnvironments ||
              (staging && item.customEnvironmentIds?.includes(staging)),
          ),
        ].map(({ key }) => key),
  );

  const names = SETTINGS.filter(
    ({ apps, onlyProduction }) =>
      apps.includes(project.app) && (target === "production" || !onlyProduction),
  ).flatMap((group) => group.names);

  const domain = target === "production" ? project.productionDomain : project.stagingDomain;

  return [
    ...(target === "staging" && !staging ? ["the staging environment"] : []),
    ...(domains.some(({ name }) => name === domain) ? [] : [`the domain ${domain}`]),
    ...names.filter((name) => !set.has(name)).toSorted(),
  ];
}

/**
 * The apps go live together, so one that can't run would stop them all halfway. Throws before
 * anything is migrated or built, naming what each project lacks and never a value.
 */
export async function checkProjectSettings(target: Target): Promise<void> {
  const projects = await Promise.all(
    PROJECTS.map(async (project) => ({
      missing: await findMissing(project, target),
      name: project.name,
    })),
  );

  const lacking = projects.filter(({ missing }) => missing.length > 0);

  if (lacking.length > 0) {
    throw new Error(
      [
        `Nothing was deployed: these Vercel projects lack what ${target} needs.`,
        ...lacking.map(({ missing, name }) => `${name}: ${missing.join(", ")}`),
      ].join("\n"),
    );
  }

  process.stdout.write(`Every project has what ${target} needs\n`);
}

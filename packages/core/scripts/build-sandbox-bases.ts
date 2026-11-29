import { chunk } from "@zoonk/utils/chunk";
import { buildSandboxBase } from "../src/library/activities/programs/build-sandbox-base";
import { SANDBOX_LANGUAGE_IDS } from "../src/library/activities/programs/program-languages";
import { sandboxLanguageSchema } from "../src/library/activities/programs/sandbox-contract";

const args = process.argv.slice(2);
const MAX_CONCURRENT_BUILDS = 16;
const VERIFY_ALL = "--verify-fork";
const VERIFY_NEW = "--verify-new-forks";

function forkVerification() {
  if (args.includes(VERIFY_ALL)) {
    return "all";
  }

  return args.includes(VERIFY_NEW) ? "new" : "none";
}

const verifyFork = forkVerification();

const languages = args
  .filter((arg) => arg !== VERIFY_ALL && arg !== VERIFY_NEW)
  .map((arg) => sandboxLanguageSchema.parse(arg));

const selected = languages.length === 0 ? SANDBOX_LANGUAGE_IDS : [...new Set(languages)];

const {
  VERCEL_ORG_ID: teamId,
  VERCEL_PROJECT_ID_API: projectId,
  VERCEL_TOKEN: token,
} = process.env;

if ([teamId, projectId, token].some(Boolean) && !(teamId && projectId && token)) {
  throw new Error(
    "Set VERCEL_ORG_ID, VERCEL_PROJECT_ID_API and VERCEL_TOKEN together, or use the API project's OIDC",
  );
}

const options = teamId && projectId && token ? { projectId, teamId, token } : undefined;

const failures: unknown[] = [];

for (const batch of chunk(selected, MAX_CONCURRENT_BUILDS)) {
  // oxlint-disable-next-line no-await-in-loop -- wait for this batch before starting more VMs
  const builds = await Promise.allSettled(
    batch.map((language) => buildSandboxBase({ language, options, verifyFork })),
  );

  failures.push(
    ...builds.flatMap((build) => (build.status === "rejected" ? [build.reason as unknown] : [])),
  );
}

if (failures.length > 0) {
  throw new AggregateError(failures, "Some sandbox bases failed to build");
}

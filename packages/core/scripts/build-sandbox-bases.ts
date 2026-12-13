import { safeAsync } from "@zoonk/utils/error";
import { inWaves } from "@zoonk/utils/waves";
import { buildSandboxBase } from "../src/library/activities/programs/build-sandbox-base";
import { SANDBOX_LANGUAGE_IDS } from "../src/library/activities/programs/program-languages";
import { sandboxLanguageSchema } from "../src/library/activities/programs/sandbox-contract";

const MAX_CONCURRENT_BUILDS = 16;
const languages = process.argv.slice(2).map((arg) => sandboxLanguageSchema.parse(arg));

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

const builds = await inWaves(selected, MAX_CONCURRENT_BUILDS, (language) =>
  safeAsync(() => buildSandboxBase({ language, options })),
);

const failures = builds.flatMap((build) => build.error ?? []);

if (failures.length > 0) {
  throw new AggregateError(failures, "Some sandbox bases failed to build");
}

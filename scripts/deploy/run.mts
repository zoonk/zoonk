import { asAppRole, giveDatabaseToAppRole } from "../../packages/db/src/app-role.ts";
import { deployBlog } from "./blog.mts";
import { requiredEnv } from "./config.mts";
import { assertPullRequestOpen, cancelBuilds, deploy } from "./deployment.mts";
import { assertPreviewAdmitted } from "./preview-runs.mts";
import { prepareProductionMigration } from "./production-migration.mts";
import { checkProjectSettings } from "./project-settings.mts";
import { assertPullRequestReleasePostsLive } from "./release-posts.mts";

const command = process.argv[2] ?? "";

switch (command) {
  case "admit-preview":
    assertPreviewAdmitted();
    break;
  case "check-preview":
    await assertPullRequestOpen();
    break;
  case "cancel-previews":
    await cancelBuilds();
    break;
  case "cancel-run":
    await cancelBuilds({
      runId: `${requiredEnv("GITHUB_RUN_ID")}-${requiredEnv("GITHUB_RUN_ATTEMPT")}`,
    });

    break;
  case "blog":
    await deployBlog("production");
    break;
  case "blog-preview":
    await deployBlog("preview");
    break;
  case "preview":
  case "staging":
  case "production": {
    const owner = requiredEnv("DATABASE_URL_UNPOOLED");

    for (const key of ["DATABASE_URL", "DATABASE_URL_UNPOOLED"]) {
      const url = asAppRole(requiredEnv(key));
      process.stdout.write(`::add-mask::${new URL(url).password}\n::add-mask::${url}\n`);
      process.env[key] = url;
    }

    await giveDatabaseToAppRole({ test: false, url: owner });
    await deploy(command);
    break;
  }
  case "check-settings": {
    const target = requiredEnv("DEPLOY_TARGET");

    if (target !== "production" && target !== "staging") {
      throw new Error("Only production and staging projects have settings to check");
    }

    await checkProjectSettings(target);
    break;
  }
  case "prepare-migration":
    await prepareProductionMigration();
    break;
  case "check-release-posts":
    await assertPullRequestReleasePostsLive();
    break;
  default:
    throw new Error(
      "Expected admit-preview, blog, blog-preview, check-preview, check-release-posts, check-settings, cancel-previews, cancel-run, prepare-migration, preview, staging, or production",
    );
}

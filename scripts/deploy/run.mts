import { deployBlog } from "./blog.mts";
import { requiredEnv } from "./config.mts";
import { assertPullRequestOpen, cancelBuilds, deploy } from "./deployment.mts";
import { prepareProductionMigration } from "./production-migration.mts";
import { assertPullRequestReleasePostsLive } from "./release-posts.mts";

const command = process.argv[2] ?? "";

switch (command) {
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
  case "production":
    await deploy(command);
    break;
  case "prepare-migration":
    await prepareProductionMigration();
    break;
  case "check-release-posts":
    await assertPullRequestReleasePostsLive();
    break;
  default:
    throw new Error(
      "Expected blog, blog-preview, check-preview, check-release-posts, cancel-previews, cancel-run, prepare-migration, preview, staging, or production",
    );
}

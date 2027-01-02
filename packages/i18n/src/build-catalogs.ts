import { posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const catalogWorkspaces = {
  api: [".", "../../packages/player"],
  main: [
    ".",
    "../../packages/player",
    "../../packages/learn",
    "../../packages/learner-web",
    "../../packages/company-prices",
  ],
  schools: [
    ".",
    "../../packages/player",
    "../../packages/learn",
    "../../packages/learner-web",
    "../../packages/company-prices",
  ],
  sites: [
    ".",
    "../../packages/editor",
    "../../packages/player",
    "../../packages/learn",
    "../../packages/learner-web",
    "../../packages/company-prices",
  ],
  teams: [
    ".",
    "../../packages/editor",
    "../../packages/player",
    "../../packages/learn",
    "../../packages/learner-web",
    "../../packages/company-prices",
  ],
};

const SCRATCH_DIRECTORY = "./.e2e-catalogs";

type E2EApp = keyof typeof catalogWorkspaces;

function getCatalogWorkspaces(app: E2EApp) {
  return catalogWorkspaces[app].map((workspace) => ({
    scratch: `${SCRATCH_DIRECTORY}/${workspace === "." ? app : posix.basename(workspace)}`,
    source: `${workspace}/messages`,
    workspace,
  }));
}

/** @public */
export function getBuildCatalogs({ app, e2e }: { app: E2EApp; e2e: boolean }) {
  const catalogs = getCatalogWorkspaces(app);
  const loader = new URL("../../../scripts/e2e/redirect-catalog.mts", import.meta.url);
  const loaderPath = relative(process.cwd(), fileURLToPath(loader)).split(sep).join("/");

  return {
    paths: catalogs.map(({ scratch, source }) => (e2e ? scratch : source)),
    rules: {
      "*.po": e2e
        ? catalogs.map(({ scratch, source }) => ({
            as: "*.js",
            condition: { path: `${source}/*.po` },
            loaders: [
              { loader: loaderPath, options: { directory: posix.relative(source, scratch) } },
            ],
          }))
        : [],
    },
    workspaces: catalogs,
  };
}

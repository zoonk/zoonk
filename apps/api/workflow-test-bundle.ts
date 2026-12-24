import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BaseBuilder, createBaseBuilderConfig } from "@workflow/builders";
import { type TestProject } from "vitest/node";

declare module "vitest" {
  // oxlint-disable-next-line typescript/consistent-type-definitions -- Only an interface merges.
  interface ProvidedContext {
    workflowTestRoot: string;
  }
}

/** Where `@workflow/vitest` looks for the bundle by default. */
const OUT_DIR = join(import.meta.dirname, ".workflow-vitest");

/**
 * Workspace packages stay imports so steps share the test's copy: its `vi.mock` reaches them, and an
 * inlined `@zoonk/db`'s `sql` fragments would fail the test's Prisma `instanceof Sql`. Inlined, they
 * also pull every package they use into a 21 MB bundle that Vite is slow to transform.
 */
class ApiWorkflowTestBuilder extends BaseBuilder {
  constructor() {
    super({
      ...createBaseBuilderConfig({
        dirs: ["src", "scripts"],
        externalPackages: ["@zoonk/*"],
        workingDir: import.meta.dirname,
      }),
      buildTarget: "next",
      suppressCreateManifestLogs: true,
      suppressCreateWebhookBundleLogs: true,
      suppressCreateWorkflowsBundleLogs: true,
    });
  }

  async build() {
    await mkdir(OUT_DIR, { recursive: true });
    const inputFiles = await this.getInputFiles();

    await this.createCombinedBundle({
      bundleFinalOutput: false,
      bundleTransitiveLocalStepDependencies: true,
      externalizeNonSteps: true,
      flowOutfile: join(OUT_DIR, "combined.mjs"),
      format: "esm",
      // The scripts that write or read content for real run a workflow too.
      inputFiles: inputFiles.filter((file) => /\.(?:integration\.test|reread)\.ts$/u.test(file)),
      stepsOutfile: join(OUT_DIR, "__step_registrations.mjs"),
    });
  }
}

export default async function setup(project: TestProject) {
  await new ApiWorkflowTestBuilder().build();

  const root = await mkdtemp(join(tmpdir(), "zoonk-workflow-test-"));
  project.provide("workflowTestRoot", root);

  // Local queues can still write during global teardown. Vitest closes the worker pool before onClose.
  project.vitest.onClose(() => rm(root, { force: true, recursive: true }));
}

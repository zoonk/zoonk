import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "vitest";
import { buildFailureSummary, findErrorContexts } from "./summarize-failures.mts";

describe("Playwright failure summary", () => {
  it("returns empty output when the results directory is missing or has no contexts", async () => {
    const root = await mkdtemp(join(tmpdir(), "zoonk-failure-summary-empty-"));

    try {
      assert.equal(
        await buildFailureSummary({ directory: join(root, "missing"), heading: "E2E" }),
        "",
      );

      assert.equal(await buildFailureSummary({ directory: root, heading: "E2E" }), "");
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });

  it("collects error-context.md files in sorted order and caps large summaries", async () => {
    const root = await mkdtemp(join(tmpdir(), "zoonk-failure-summary-"));

    try {
      const first = join(root, "a-test-chromium");
      const second = join(root, "b-test-chromium");
      await Promise.all([mkdir(first, { recursive: true }), mkdir(second, { recursive: true })]);

      await Promise.all([
        writeFile(join(first, "error-context.md"), "# Failure A\nbutton Save not found\n"),
        writeFile(join(second, "error-context.md"), "# Failure B\ntimeout waiting for /today\n"),
        writeFile(join(second, "trace.zip"), "ignored"),
      ]);

      const found = await findErrorContexts(root);
      assert.equal(found.length, 2);

      const full = await buildFailureSummary({ directory: root, heading: "Main E2E" });
      assert.match(full, /## Main E2E \(2 failure contexts\)/u);
      assert.match(full, /a-test-chromium\/error-context\.md/u);
      assert.match(full, /button Save not found/u);
      assert.match(full, /timeout waiting for \/today/u);

      const capped = await buildFailureSummary({
        directory: root,
        heading: "Main E2E",
        maxBytes: 80,
      });

      assert.match(capped, /Truncated remaining failure contexts/u);
    } finally {
      await rm(root, { force: true, recursive: true });
    }
  });
});

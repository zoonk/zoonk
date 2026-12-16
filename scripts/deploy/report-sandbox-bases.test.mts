import { describe, expect, it } from "vitest";
import { reportSandboxBases } from "./report-sandbox-bases.mts";
import current from "./sandbox-bases.json" with { type: "json" };
import { sandboxManifest } from "./sandbox-manifest.mts";

const projectId = "api-project";
const now = Date.UTC(2026, 11, 1);
const old = Date.UTC(2026, 10, 1);
const page = { capturedAt: now, complete: true, next: null, projectId };

const roster = ["production", "rollback", "preview", "staging", "building"].map((id, index) => ({
  id,
  projectId,
  sha: String(index).repeat(40),
}));

const manifests = roster.map(({ id, sha }) => {
  const bases = [`code-go-${sha.slice(0, 12)}`];

  return {
    bases,
    id,
    meta: { ciCommitSha: sha, ciSandboxManifest: sandboxManifest(sha, bases) },
    projectId,
    recipesVerified: true,
  };
});

const orphan = "code-go-ffffffffffff";
const names = [...manifests.flatMap((row) => row.bases), ...current, orphan];

const sandboxes = names.map((name) => ({
  createdAt: old,
  currentSnapshotId: `snap-${name}`,
  name,
  persistent: true,
  status: "stopped",
  tags: { zoonkCodeForkVerified: "yes", zoonkCodeReady: "yes" },
  updatedAt: old,
}));

const snapshots = sandboxes.map((row) => ({
  createdAt: old,
  id: row.currentSnapshotId,
  lastUsedAt: old,
  sizeBytes: 123,
  status: "created",
  updatedAt: old,
}));

const input = {
  deployments: { ...page, productionId: "production", rows: roster },
  manifests,
  sandboxes: { ...page, rows: sandboxes },
  snapshots: { ...page, rows: snapshots },
};

describe(reportSandboxBases, () => {
  it("counts only old, verified, unused snapshots and protects every deployment and current recipe", () => {
    const report = reportSandboxBases(input, projectId, now);

    expect(report.blocked).toBeNull();

    expect(report.rows.filter((row) => !row.hold)).toStrictEqual([
      { bytes: 123, hold: null, name: orphan },
    ]);

    expect(report.candidateBytes).toBe(123);
  });

  it.each([
    { deployments: { ...input.deployments, next: "more" } },
    { deployments: { ...input.deployments, productionId: "missing" } },
    { deployments: { ...input.deployments, rows: [] } },
    { sandboxes: { ...input.sandboxes, complete: false } },
    { snapshots: { ...input.snapshots, capturedAt: old } },
    {
      snapshots: {
        ...input.snapshots,
        rows: snapshots.map((row) => ({ ...row, lastUsedAt: old / 1000 })),
      },
    },
    { snapshots: { ...input.snapshots, projectId: "other" } },
    { snapshots: { ...input.snapshots, rows: [...snapshots, ...snapshots] } },
    { manifests: manifests.slice(1) },
    { manifests: manifests.map((row) => ({ ...row, recipesVerified: false })) },
    { manifests: manifests.map((row) => ({ ...row, bases: [orphan] })) },
    {
      manifests: manifests.map((row) => ({
        ...row,
        meta: { ...row.meta, ciCommitSha: "f".repeat(40) },
      })),
    },
  ])("blocks all candidates on incomplete or inconsistent coverage %#", (patch) => {
    const report = reportSandboxBases({ ...input, ...patch }, projectId, now);

    expect(report.blocked).toBeTruthy();
    expect(report.candidateBytes).toBe(0);
  });

  it.each([
    { sandbox: { status: "running" } },
    { sandbox: { tags: undefined } },
    { sandbox: { persistent: false } },
    { sandbox: { name: "code-unknown" } },
    { sandbox: { currentSnapshotId: "missing" } },
    { sandbox: { updatedAt: now } },
    { image: { lastUsedAt: now } },
    { image: { lastUsedAt: undefined } },
    { image: { sizeBytes: undefined } },
    { image: { status: "failed" } },
  ])("holds active, recent or uncertain bases %#", ({ sandbox, image }) => {
    const report = reportSandboxBases(
      {
        ...input,
        sandboxes: { ...page, rows: [{ ...sandboxes.at(-1), ...sandbox }] },
        snapshots: { ...page, rows: [{ ...snapshots.at(-1), ...image }] },
      },
      projectId,
      now,
    );

    expect(report.blocked).toBeNull();
    expect(report.rows[0]?.hold).toBeTruthy();
    expect(report.candidateBytes).toBe(0);
  });
});

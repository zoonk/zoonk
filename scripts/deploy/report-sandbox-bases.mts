import { readFileSync } from "node:fs";
import { z } from "zod";
import current from "./sandbox-bases.json" with { type: "json" };
import { sandboxManifest } from "./sandbox-manifest.mts";

const DAY = 86_400_000;
const GRACE_DAYS = 14;
const GRACE = GRACE_DAYS * DAY;
const MAX_AGE = 60 * 60 * 1000;
const baseName = /^code-[a-z0-9]+(?:-[a-z0-9]+)*-[a-f0-9]{12}$/u;
const id = z.string().trim().min(1);
const time = z.int().min(Date.parse("2020-01-01T00:00:00Z"));
const sha = z.string().regex(/^[a-f0-9]{40}$/u);

const deployment = z.object({ id, projectId: id, sha });

const manifest = z.object({
  bases: z.array(z.string().regex(baseName)).nonempty(),
  id,
  meta: z.object({ ciCommitSha: sha, ciSandboxManifest: id }),
  projectId: id,
  recipesVerified: z.literal(true),
});

const base = z.object({
  createdAt: time,
  currentSnapshotId: id.optional(),
  name: id,
  persistent: z.boolean(),
  status: id,
  tags: z.object({ zoonkCodeForkVerified: z.string(), zoonkCodeReady: z.string() }).optional(),
  updatedAt: time,
});

const snapshot = z.object({
  createdAt: time,
  id,
  lastUsedAt: time.optional(),
  sizeBytes: z.int().nonnegative().optional(),
  status: id,
  updatedAt: time,
});

const page = z.object({
  capturedAt: time,
  complete: z.literal(true),
  next: z.null(),
  projectId: id,
});

const inventory = z.object({
  deployments: page.extend({ productionId: id, rows: z.array(deployment).nonempty() }),
  manifests: z.array(manifest),
  sandboxes: page.extend({ rows: z.array(base) }),
  snapshots: page.extend({ rows: z.array(snapshot) }),
});

type Inventory = z.infer<typeof inventory>;

function unique(values: string[]) {
  return new Set(values).size === values.length;
}

function coverageProblem(input: Inventory, projectId: string, now: number) {
  const { deployments, manifests, sandboxes, snapshots } = input;
  const pages = [deployments, sandboxes, snapshots];

  if (
    pages.some(
      (row) =>
        row.projectId !== projectId || row.capturedAt > now || now - row.capturedAt > MAX_AGE,
    )
  ) {
    return "Wrong project or stale capture";
  }

  if (
    !deployments.rows.some((row) => row.id === deployments.productionId) ||
    deployments.rows.length !== manifests.length ||
    !unique(deployments.rows.map((row) => row.id))
  ) {
    return "Incomplete deployment roster";
  }

  const byId = new Map(manifests.map((row) => [row.id, row]));

  for (const row of deployments.rows) {
    const record = byId.get(row.id);

    if (
      !record ||
      row.projectId !== projectId ||
      record.projectId !== projectId ||
      record.meta.ciCommitSha !== row.sha ||
      record.meta.ciSandboxManifest !== sandboxManifest(row.sha, record.bases) ||
      !unique(record.bases.map((name) => name.slice(0, name.lastIndexOf("-"))))
    ) {
      return "Missing or inconsistent deployment manifest";
    }
  }

  if (
    !unique(sandboxes.rows.map((row) => row.name)) ||
    !unique(sandboxes.rows.flatMap((row) => row.currentSnapshotId ?? [])) ||
    !unique(snapshots.rows.map((row) => row.id))
  ) {
    return "Ambiguous sandbox or snapshot";
  }

  return null;
}

function holdReason(
  sandbox: z.infer<typeof base>,
  image: z.infer<typeof snapshot> | undefined,
  protectedNames: Set<string>,
  now: number,
) {
  if (protectedNames.has(sandbox.name)) {
    return "Referenced by source or a deployment";
  }

  if (
    !baseName.test(sandbox.name) ||
    !sandbox.persistent ||
    sandbox.status !== "stopped" ||
    sandbox.tags?.zoonkCodeReady !== "yes" ||
    sandbox.tags.zoonkCodeForkVerified !== "yes"
  ) {
    return "Unverified or active base";
  }

  if (
    image?.status !== "created" ||
    image.sizeBytes === undefined ||
    image.lastUsedAt === undefined ||
    image.createdAt > image.updatedAt ||
    sandbox.createdAt > sandbox.updatedAt ||
    image.lastUsedAt < image.createdAt
  ) {
    return "Incomplete snapshot history";
  }

  if (Math.max(image.lastUsedAt, image.updatedAt, sandbox.updatedAt) >= now - GRACE) {
    return "Within grace period";
  }

  return null;
}

export function reportSandboxBases(input: unknown, projectId: string, now = Date.now()) {
  const parsed = inventory.safeParse(input);

  if (!parsed.success) {
    return { blocked: "Invalid or incomplete inventory", candidateBytes: 0, rows: [] };
  }

  const data = parsed.data;
  const blocked = coverageProblem(data, projectId, now);
  const protectedNames = new Set([...current, ...data.manifests.flatMap((row) => row.bases)]);
  const images = new Map(data.snapshots.rows.map((row) => [row.id, row]));

  const rows = data.sandboxes.rows
    .filter((row) => row.name.startsWith("code-"))
    .map((row) => {
      const image = images.get(row.currentSnapshotId ?? "");
      const hold = blocked ?? holdReason(row, image, protectedNames, now);
      return { bytes: image?.sizeBytes ?? null, hold, name: row.name };
    });

  return {
    blocked,
    candidateBytes: rows.reduce((sum, row) => sum + (row.hold ? 0 : (row.bytes ?? 0)), 0),
    rows,
  };
}

if (import.meta.main) {
  const [project, file] = process.argv.slice(2);

  if (!project || !file) {
    throw new Error(
      "Usage: node scripts/deploy/report-sandbox-bases.mts <API project ID> <inventory.json>",
    );
  }

  const report = reportSandboxBases(JSON.parse(readFileSync(file, "utf8")), project);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);

  if (report.blocked) {
    process.exitCode = 1;
  }
}

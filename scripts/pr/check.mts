import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { readCaptures } from "../verify/alignment-validate.mts";
import { evaluateFile } from "../verify/alignment.mts";
import { type Body, sectionProblems } from "./device-section.mts";
import { type BuildInputs, outdatedSince, readInputs } from "./inputs.mts";
import { isRemote } from "./locate.mts";
import {
  type AlignmentReport,
  type CaptureItem,
  type Finding,
  type ManifestItem,
  buildOf,
  deviceLine,
  isRecorded,
  readAlignment,
  readManifest,
  readOf,
} from "./media.mts";
import { commitIncludes, latestScreenChange, sha256File } from "./provenance.mts";
import { type CheckResult, type Problem } from "./report.mts";

type Entry = { folder: string; inputs?: BuildInputs; item: ManifestItem };

type Judged = AlignmentReport & { refused?: string };

type Manifest = { alignment: Judged; folder: string; inputs?: BuildInputs; items: ManifestItem[] };

/**
 * The captures a folder holds are judged here, by the one evaluator, whatever wrote them: a native
 * capture stores captures without findings, and stored findings could be older than the rules.
 */
function judge(report: AlignmentReport): Judged {
  if (!report.captures?.length) {
    return report;
  }

  const read = readCaptures(report);

  if (read.kind !== "captures") {
    return { ...report, refused: read.kind === "invalid" ? read.problems : "no captures" };
  }

  return { ...report, ...evaluateFile(read.file) };
}

async function loadManifests(folders: string[]): Promise<Manifest[]> {
  const unique = [...new Set(folders.map((folder) => resolve(folder)))];

  return Promise.all(
    unique.map(async (folder) => {
      const [alignment, inputs, items] = await Promise.all([
        readAlignment(folder),
        readInputs(folder),
        readManifest(folder),
      ]);

      return { alignment: judge(alignment), folder, inputs, items: items ?? [] };
    }),
  );
}

type Git = {
  includes: (commit: string, ancestor: string) => Promise<boolean>;
  lastAndroidChange: (commit: string) => Promise<Date>;
  outdatedBy: (item: CaptureItem, inputs?: BuildInputs) => Promise<string | undefined>;
};

function cachedGit(repository: string): Git {
  const included = new Map<string, Promise<boolean>>();

  return {
    includes: async (commit, ancestor) => {
      const key = `${commit} ${ancestor}`;

      if (!included.has(key)) {
        included.set(key, commitIncludes({ ancestor, commit, repository }));
      }

      return included.get(key) ?? false;
    },
    lastAndroidChange: async (commit) => latestScreenChange({ app: "android", commit, repository }),
    outdatedBy: outdatedSince(repository),
  };
}

async function buildProblems({
  git,
  inputs,
  item,
  picture,
}: {
  git: Git;
  inputs?: BuildInputs;
  item: CaptureItem;
  picture: string;
}): Promise<Problem[]> {
  const { changes, commit, id } = buildOf(item);

  // An emulator's app names no commit: its line under the device heading says so.
  if (item.device && commit === "unknown") {
    return [];
  }

  if (id === "unknown") {
    return [{ kind: "unknown-build", picture }];
  }

  if (changes) {
    return [{ kind: "uncommitted", picture }];
  }

  const head = await git.outdatedBy(item, inputs);

  return head === undefined ? [] : [{ detail: head, kind: "stale", picture }];
}

async function showsFix({ fix, git, item }: { fix: string; git: Git; item: CaptureItem }) {
  const { commit, id } = buildOf(item);

  if (item.platform !== "android" || !item.device || commit !== "unknown") {
    return git.includes(commit, fix);
  }

  const timestamp = /^installed (?<at>\S+), app \S/u.exec(id)?.groups?.at ?? "";
  const installedAt = new Date(timestamp);

  if (installedAt.toJSON() !== timestamp || !(await git.includes("HEAD", fix))) {
    return false;
  }

  return installedAt >= (await git.lastAndroidChange(fix));
}

async function findingProblems({
  findings,
  git,
  item,
  picture,
}: {
  findings: Finding[];
  git: Git;
  item: CaptureItem;
  picture: string;
}): Promise<Problem[]> {
  const problems = await Promise.all(
    findings.map(async (finding): Promise<Problem | undefined> => {
      const detail = `${finding.id}: ${finding.text}`;

      if (finding.state === "open") {
        return { detail, kind: "finding", picture };
      }

      if (finding.state === "fixed") {
        const shown = await showsFix({ fix: finding.commit, git, item });
        return shown ? undefined : { detail, kind: "fixed-not-retaken", picture };
      }

      return undefined;
    }),
  );

  return problems.filter((problem) => problem !== undefined);
}

async function itemProblems({
  git,
  inputs,
  item,
  picture,
}: {
  git: Git;
  inputs?: BuildInputs;
  item: ManifestItem;
  picture: string;
}): Promise<Problem[]> {
  if (item.side === "before") {
    return [];
  }

  if (!isRecorded(item)) {
    return [{ kind: "pending", picture }];
  }

  const read = readOf(item);

  const findings: Problem[] = read
    ? await findingProblems({ findings: read.findings, git, item, picture })
    : [{ kind: "unread", picture }];

  return [...(await buildProblems({ git, inputs, item, picture })), ...findings];
}

/**
 * Matched by bytes, so a capture copied elsewhere keeps its record. Every after record with those
 * bytes applies, so no other record, whatever its order, excuses a picture an after holds to more.
 */
async function pictureProblems({
  byHash,
  byPath,
  git,
  picture,
}: {
  byHash: Map<string, Entry[]>;
  byPath: Map<string, Entry>;
  git: Git;
  picture: string;
}): Promise<{ entries: Entry[]; problems: Problem[] }> {
  if (isRemote(picture)) {
    return { entries: [], problems: [{ kind: "remote", picture }] };
  }

  if (!existsSync(picture)) {
    return { entries: [], problems: [{ kind: "missing", picture }] };
  }

  const sha256 = await sha256File(picture);
  const own = byPath.get(picture);

  if (own && own.item.sha256 !== sha256) {
    return { entries: [], problems: [{ kind: "changed", picture }] };
  }

  const entries = byHash.get(sha256) ?? [];

  if (entries.length === 0) {
    return { entries, problems: [{ kind: "unrecorded", picture }] };
  }

  const afters = entries.filter(({ item }) => item.side === "after");

  const problems = await Promise.all(
    afters.map(async ({ inputs, item }) => itemProblems({ git, inputs, item, picture })),
  );

  const unique = new Map(problems.flat().map((problem) => [JSON.stringify(problem), problem]));
  return { entries, problems: [...unique.values()] };
}

/** A device picture has no capture to measure: it's shown under its own heading instead. */
function measured({ alignment, items }: Manifest): boolean {
  const { captures = [], findings = [] } = alignment;
  const captured = items.some((item) => isRecorded(item) && !item.device);
  return !captured || captures.length + findings.length > 0;
}

function alignmentProblems({ alignment, folder }: Manifest): Problem[] {
  if (alignment.refused !== undefined) {
    const [first = ""] = alignment.refused.split("\n");
    const detail = `alignment.json isn't a capture the evaluator reads: ${first}`;
    return [{ detail, kind: "alignment", picture: folder }];
  }

  // The evaluator's verdict: what fails and what it couldn't measure, as `verify:alignment` fails.
  const { findings = [], summary = {} } = alignment;

  const messages = [
    ...new Set(
      findings.flatMap((finding) => {
        if (finding.level === "fail" && !finding.exception) {
          return [finding.message];
        }

        return finding.level === "not-measured" ? [`not measured: ${finding.message}`] : [];
      }),
    ),
  ];

  const counted = [
    ...(summary.unresolved ? [`${summary.unresolved} unresolved`] : []),
    ...(summary.notMeasured ? [`${summary.notMeasured} not measured`] : []),
  ];

  const missing = summary.scenariosMissing ?? 0;
  const details = messages.length > 0 ? messages : counted;

  const problems: Problem[] = details.map((detail) => ({
    detail,
    kind: "alignment",
    picture: folder,
  }));

  return missing > 0
    ? [...problems, { detail: `${missing} missing`, kind: "scenarios", picture: folder }]
    : problems;
}

/** A device record, where no measured capture records the same bytes. */
function deviceItem(entries: Entry[]): CaptureItem | undefined {
  const afters = entries.flatMap(({ item }) =>
    item.side === "after" && isRecorded(item) ? [item] : [],
  );

  return afters.every((item) => item.device) ? afters[0] : undefined;
}

/**
 * Before pictures need only their capture record: an old before is expected. After pictures also
 * need a known, committed build that no later change to what draws them outdates (`cachedGit`), and
 * a read with no unresolved finding. A native picture without its platform's record is pending.
 * A device picture, which nothing measures, is held to the section the tool writes (`body`).
 */
export async function checkPictures({
  body,
  manifests,
  pictures,
  repository,
  unsupported = [],
}: {
  body?: Body;
  manifests: string[];
  pictures: string[];
  repository: string;
  unsupported?: string[];
}): Promise<CheckResult> {
  const loaded = await loadManifests(manifests);
  const git = cachedGit(repository);

  const entries = loaded.flatMap(({ folder, inputs, items }) =>
    items.map((item) => ({ folder, inputs, item })),
  );

  const byHash = Map.groupBy(entries, (entry) => entry.item.sha256);
  const byPath = new Map(entries.map((entry) => [resolve(entry.folder, entry.item.file), entry]));

  const capturedAfters = body
    ? entries.flatMap(({ folder, item }) =>
        item.side === "after" ? [resolve(folder, item.file)] : [],
      )
    : [];

  const unique = [...new Set([...pictures, ...capturedAfters])];

  const checked = await Promise.all(
    unique.map(async (picture) => ({
      picture,
      ...(await pictureProblems({ byHash, byPath, git, picture })),
    })),
  );

  const devices = new Map(
    checked.flatMap(({ entries: found, picture }) => {
      const item = deviceItem(found);
      return item ? [[picture, item] as const] : [];
    }),
  );

  const matched = new Set(checked.flatMap(({ entries: found }) => found));
  const after = [...matched].flatMap(({ item }) => (item.side === "after" ? [item] : []));

  // A before's layout is the fault the change fixes, so only folders holding an after are judged.
  const judged = new Set(
    [...matched].flatMap(({ folder, item }) => (item.side === "after" ? [folder] : [])),
  );

  const read = after.flatMap((item) => readOf(item) ?? []);

  const reads = {
    carried: read.filter((record) => record.carriedFrom).length,
    missing: after.length - read.length,
    new: read.filter((record) => !record.carriedFrom).length,
  };

  const judgedManifests = loaded.filter(({ folder }) => judged.has(folder));
  const fromAlignment = judgedManifests.flatMap((manifest) => alignmentProblems(manifest));
  const unreadable = unsupported.map((detail): Problem => ({ detail, kind: "unsupported" }));

  return {
    checked: unique.length,
    devices: [...devices].map(([picture, item]) => ({ line: deviceLine(item), picture })),
    findings: read.flatMap(({ findings }) => findings),
    limits: judgedManifests
      .filter(({ alignment }) => alignment.captures?.length && !alignment.refused)
      .flatMap(({ alignment }) => alignment.summary?.notMeasurable ?? []),
    notMeasured: judgedManifests.filter((manifest) => !measured(manifest)).length,
    nothingDeclared: judgedManifests
      .flatMap(({ alignment }) => alignment.captures ?? [])
      .filter((screen) => screen.elements?.length === 0).length,
    problems: [
      ...unreadable,
      ...checked.flatMap(({ problems }) => problems),
      ...sectionProblems(body, devices),
      ...fromAlignment,
    ],
    reads,
  };
}

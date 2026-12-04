import { existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  type JudgedAlignment,
  alignmentProblems,
  readJudgedAlignment,
} from "./alignment-report.mts";
import { type Body, sectionProblems } from "./device-section.mts";
import { type BuildInputs, outdatedSince, readInputs } from "./inputs.mts";
import { isRemote } from "./locate.mts";
import {
  type CaptureItem,
  type Finding,
  type ManifestItem,
  buildOf,
  deviceLine,
  isRecorded,
  isScanFault,
  readManifest,
  readOf,
} from "./media.mts";
import { commitIncludes, latestScreenChange, sha256File } from "./provenance.mts";
import { type CheckResult, type Problem } from "./report.mts";
import { type Sketches, scanProblems } from "./scan.mts";
import { sketchesIn } from "./sketches.mts";

type Entry = { folder: string; inputs?: BuildInputs; item: ManifestItem };

type Manifest = {
  alignment: JudgedAlignment;
  folder: string;
  inputs?: BuildInputs;
  items: ManifestItem[];
};

async function loadManifests(folders: string[]): Promise<Manifest[]> {
  const unique = [...new Set(folders.map((folder) => resolve(folder)))];

  return Promise.all(
    unique.map(async (folder) => {
      const [alignment, inputs, items] = await Promise.all([
        readJudgedAlignment(folder),
        readInputs(folder),
        readManifest(folder),
      ]);

      return { alignment: alignment ?? {}, folder, inputs, items: items ?? [] };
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

      if (finding.state === "open" || (finding.state === "not-a-fault" && isScanFault(finding))) {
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
  sketches,
}: {
  git: Git;
  inputs?: BuildInputs;
  item: ManifestItem;
  picture: string;
  sketches: Sketches;
}): Promise<Problem[]> {
  if (item.side !== "after") {
    return [];
  }

  if (!isRecorded(item)) {
    return [{ kind: "pending", picture }];
  }

  const read = readOf(item);

  const findings: Problem[] = read
    ? [
        ...(await scanProblems({ item, picture, read, sketches })),
        ...(await findingProblems({ findings: read.findings, git, item, picture })),
      ]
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
  sketches,
}: {
  byHash: Map<string, Entry[]>;
  byPath: Map<string, Entry>;
  git: Git;
  picture: string;
  sketches: Sketches;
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
    afters.map(async ({ inputs, item }) => itemProblems({ git, inputs, item, picture, sketches })),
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
 * a read with no unresolved finding: on a phone picture one that answers the scan, with the sketch
 * of a screen it found new. A native picture without its platform's record is pending.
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

  const drawn = loaded.flatMap(({ folder, items }) => sketchesIn(folder, items));
  const sketchByHash = new Map(drawn.map(([, path]) => [byPath.get(path)?.item.sha256, path]));

  // A sketch copied beside the body is shown too: like a capture, it is known by its bytes.
  const copies = await Promise.all(
    pictures
      .filter((picture) => !byPath.has(picture) && !isRemote(picture) && existsSync(picture))
      .map(async (picture) => sketchByHash.get(await sha256File(picture))),
  );

  const sketches: Sketches = {
    byScreen: new Map(drawn),
    shown: new Set([...pictures, ...copies.flatMap((path) => path ?? [])]),
  };

  const checked = await Promise.all(
    unique.map(async (picture) => ({
      picture,
      ...(await pictureProblems({ byHash, byPath, git, picture, sketches })),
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

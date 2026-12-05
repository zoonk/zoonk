import { resolve } from "node:path";
import { literal } from "./device-section.mts";
import { buildHas, historyOf } from "./fix-shown.mts";
import { findManifests } from "./locate.mts";
import {
  type Finding,
  type FindingState,
  type ManifestItem,
  type Read,
  blocks,
  buildOf,
  isRecorded,
  isScanFault,
  isSketch,
  pathWithin,
  readManifest,
  readOf,
  writeManifest,
} from "./media.mts";

/** The read that holds a picture's findings: its own, or, until a retake is read, the one it kept. */
function heldBy(item: ManifestItem): Read | undefined {
  return readOf(item) ?? ("retakes" in item ? item.retakes?.read : undefined);
}

function closeIn(item: ManifestItem, close: (finding: Finding) => Finding): ManifestItem {
  if (isSketch(item)) {
    return item;
  }

  const read = readOf(item);

  if (read) {
    return { ...item, read: { ...read, findings: read.findings.map(close) } };
  }

  if (!("retakes" in item) || !item.retakes) {
    return item;
  }

  const kept = item.retakes.read;

  return {
    ...item,
    retakes: { ...item.retakes, read: { ...kept, findings: kept.findings.map(close) } },
  };
}

/**
 * The device or build of a picture the finding was read on that already had the commit named as
 * its fix: the reader saw that commit's screen, so it fixed nothing they found.
 */
async function alreadyShown({
  fix,
  id,
  items,
  repository,
}: {
  fix: string;
  id: string;
  items: ManifestItem[];
  repository: string;
}): Promise<string | undefined> {
  const read = items.flatMap((item) =>
    isRecorded(item) && readOf(item)?.findings.some((finding) => finding.id === id) ? [item] : [],
  );

  const history = historyOf(repository);
  const shown = await Promise.all(read.map(async (item) => buildHas({ fix, history, item })));
  const item = read.find((_item, index) => shown[index]);

  if (!item) {
    return undefined;
  }

  const { commit } = buildOf(item);
  return commit === "unknown" ? `from ${item.device}` : `built from ${commit.slice(0, 10)}`;
}

/** An exception names who granted it, and a not-a-fault says why; blank text says neither. */
function saysWhy(state: FindingState): boolean {
  if (state.state === "exception") {
    return state.grantedBy.trim() !== "";
  }

  return state.state !== "not-a-fault" || state.reason.trim() !== "";
}

/**
 * Closes the finding `id` on every picture under `root` that holds it. One the PR must fix never
 * goes to an issue: it closes fixed, or by an exception the agent that owns the PR records. So does a scan finding
 * (V1 to V3) on what the PR drew, which the builder's reading of the screen never closes, and no
 * finding closes fixed by a commit the picture it was read on already had.
 */
export async function resolveFinding({
  id,
  repository,
  root,
  state,
}: {
  id: string;
  repository?: string;
  root: string;
  state: FindingState;
}): Promise<void> {
  if (!saysWhy(state)) {
    throw new Error("Say who granted the exception, or why it is not a fault.");
  }

  const folders = await findManifests(root);

  const manifests = await Promise.all(
    folders.map(async (folder) => ({ folder, items: (await readManifest(folder)) ?? [] })),
  );

  const holding = manifests.filter(({ items }) =>
    items.some((item) => heldBy(item)?.findings.some((finding) => finding.id === id)),
  );

  // Two reads can give one id to the same words on the same file: what closes it must close each.
  const found = holding
    .flatMap(({ items }) => items.flatMap((item) => heldBy(item)?.findings ?? []))
    .filter((finding) => finding.id === id);

  if (found.length === 0) {
    throw new Error(`No finding ${id} under ${root}.`);
  }

  const drawn = found.find((finding) => isScanFault(finding));

  if (state.state === "not-a-fault" && drawn) {
    throw new Error(
      `${id} is a ${drawn.rule} finding on what this PR drew, raised by a reader who saw only the picture: an explanation changes nothing a learner sees. Redraw it by the carrier order (show-first.md, "When a finding asks for more"), resolve it with --fixed <commit> and retake the picture, or, when you own the PR and judge it should stay, record --exception "<you>" yourself without asking the user and list it under Judgment calls.`,
    );
  }

  const read = holding.flatMap((manifest) => manifest.items);

  const shown =
    state.state === "fixed" &&
    (await alreadyShown({ fix: state.commit, id, items: read, repository: repository ?? root }));

  if (shown) {
    throw new Error(
      `${id} was read on a picture ${shown}, which already has ${state.commit.slice(0, 10)}: that commit fixed nothing the reader saw. Fix it, resolve it with the fix's commit and retake the picture.`,
    );
  }

  const owed = found.find((finding) => blocks(finding));

  if (state.state === "issue" && owed) {
    throw new Error(
      `${id} is one this PR must fix: the PR brought it, and it misleads a learner or breaks rule ${owed.rule}. Fix it and resolve it with --fixed <commit>, or, when you own the PR and judge it should stay, record --exception "<you>" yourself without asking the user and list it under Judgment calls.`,
    );
  }

  const close = (finding: Finding): Finding =>
    finding.id === id ? { ...finding, ...state } : finding;

  await Promise.all(
    holding.map(async ({ folder, items }) =>
      writeManifest(
        folder,
        items.map((item) => closeIn(item, close)),
      ),
    ),
  );
}

function closedHow(finding: Finding): string | undefined {
  if (finding.state === "issue") {
    return `Filed in #${finding.issue}`;
  }

  if (finding.state === "not-a-fault") {
    return `Not a fault: ${literal(finding.reason)}`;
  }

  return finding.state === "exception"
    ? `Exception granted by ${literal(finding.grantedBy)}`
    : undefined;
}

/**
 * The PR body's list of every finding under `root` that closed without a fix, once each with the
 * pictures that show it, so the user accepts or overrules each one.
 */
export async function closedSection(root: string): Promise<string> {
  const folders = await findManifests(root);

  const shown = await Promise.all(
    folders.map(async (folder) =>
      ((await readManifest(folder)) ?? []).flatMap((item) =>
        (heldBy(item)?.findings ?? []).map((finding) => ({
          finding,
          picture: pathWithin(root, resolve(folder, item.file)),
        })),
      ),
    ),
  );

  const rows = [...Map.groupBy(shown.flat(), ({ finding }) => finding.id).values()].flatMap(
    (list) => {
      const finding = list[0]?.finding;
      const how = finding && closedHow(finding);
      const pictures = list.map(({ picture }) => literal(picture)).join(", ");
      return finding && how ? [`| ${literal(finding.text)} | ${pictures} | ${how} |`] : [];
    },
  );

  if (rows.length === 0) {
    return "No finding closed without a fix.";
  }

  return [
    "## Findings closed without a fix",
    "",
    "| Finding | Pictures | Closed |",
    "| --- | --- | --- |",
    ...rows,
  ].join("\n");
}

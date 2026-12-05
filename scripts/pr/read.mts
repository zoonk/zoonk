import { readFile } from "node:fs/promises";
import { historyOf } from "./fix-shown.mts";
import {
  type Finding,
  type Read,
  type Scan,
  readManifest,
  readOf,
  writeManifest,
} from "./media.mts";
import { sha256Text } from "./provenance.mts";
import { checkedRetake, isAsked, owedReads, readablePictures } from "./read-pictures.mts";
import {
  type Answers,
  answerFinding,
  answerFor,
  answersProblem,
  fixingCommit,
  hiddenProblem,
} from "./retake-answers.mts";

export type ReadFinding = { files: string[]; finding: Finding };
export type ReadScan = { files: string[]; scan: Scan };

const FINDING_ID_LENGTH = 8;

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function filesOf(file: unknown): string[] | undefined {
  const listed: unknown[] = Array.isArray(file) ? file : [file];
  const files = listed.filter((name) => isText(name));
  return files.length > 0 && files.length === listed.length ? files : undefined;
}

/** One id per finding, shared by every picture it names, so resolving it resolves them all. */
function toReadFinding(entry: unknown): ReadFinding | undefined {
  if (typeof entry !== "object" || entry === null) {
    return undefined;
  }

  const field = (key: string): unknown => Reflect.get(entry, key);

  const [before, crop, file, measurement, misleads, rule, text] = [
    "before",
    "crop",
    "file",
    "measurement",
    "misleads",
    "rule",
    "text",
  ].map((key) => field(key));

  const files = filesOf(file);
  const sorted = typeof before === "boolean" && typeof misleads === "boolean" && isText(rule);

  if (!isText(text) || !sorted || !files) {
    return undefined;
  }

  const extra = { ...(isText(measurement) && { measurement }), ...(isText(crop) && { crop }) };
  const id = sha256Text(JSON.stringify([files, text])).slice(0, FINDING_ID_LENGTH);
  return { files, finding: { before, id, misleads, rule, state: "open", text, ...extra } };
}

/**
 * The findings a reader wrote, or nothing when any entry isn't
 * `{ "file", "text", "rule", "before", "misleads" }`.
 */
export function parseFindings(parsed: unknown): ReadFinding[] | undefined {
  const entries = Array.isArray(parsed) ? parsed.map((entry) => toReadFinding(entry)) : [undefined];
  const valid = entries.filter((entry) => entry !== undefined);
  return valid.length === entries.length ? valid : undefined;
}

function toReadScan(entry: unknown): ReadScan | undefined {
  if (typeof entry !== "object" || entry === null) {
    return undefined;
  }

  const [file, first, freeLines, drawnNew] = ["file", "first", "freeLines", "new"].map(
    (key): unknown => Reflect.get(entry, key),
  );

  const files = filesOf(file);
  const lines = Array.isArray(freeLines) ? freeLines.filter((line) => isText(line)) : undefined;

  if (
    !files ||
    !isText(first) ||
    typeof drawnNew !== "boolean" ||
    !lines ||
    !Array.isArray(freeLines) ||
    lines.length !== freeLines.length
  ) {
    return undefined;
  }

  return { files, scan: { first, freeLines: lines, new: drawnNew } };
}

/**
 * The scan answers a reader wrote, or nothing when any entry isn't
 * `{ "file", "first", "freeLines", "new" }`.
 */
export function parseScans(parsed: unknown): ReadScan[] | undefined {
  const entries = Array.isArray(parsed) ? parsed.map((entry) => toReadScan(entry)) : [undefined];
  const valid = entries.filter((entry) => entry !== undefined);
  return valid.length === entries.length ? valid : undefined;
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, "utf8"));
}

export async function readAnswers({
  findings,
  scan,
}: {
  findings?: string;
  scan?: string;
}): Promise<{ entries: ReadFinding[]; scans: ReadScan[] }> {
  const entries = findings ? parseFindings(await readJson(findings)) : [];
  const scans = scan ? parseScans(await readJson(scan)) : [];

  if (!entries) {
    throw new Error(
      `${findings} must be a JSON array of { "file", "text", "rule", "before", "misleads" }, where "file" may list several pictures, "before" and "misleads" are true or false, and "measurement" and "crop" are optional.`,
    );
  }

  if (!scans) {
    throw new Error(
      `${scan} must be a JSON array of { "file", "first", "freeLines", "new" }, where "file" may list several pictures, "first" says what the eye lands on, "freeLines" lists each free line's words and "new" is true or false.`,
    );
  }

  return { entries, scans };
}

function scanProblem({
  entries,
  held,
  phones,
  root,
  scans,
}: {
  entries: ReadFinding[];
  held: string[];
  phones: string[];
  root: string;
  scans: ReadScan[];
}): string | undefined {
  const answered = scans.flatMap(({ files }) => files);
  const missing = phones.filter((id) => !answered.includes(id));
  const strays = answered.filter((id) => !phones.includes(id));

  if (missing.length > 0) {
    return `These phone pictures have no scan answer: ${missing.join(", ")}. Answer the scan READ.md asks of each, the fine ones too, and pass --scan <scan.json>.`;
  }

  if (strays.length > 0) {
    return `These scan answers name no unread phone picture under ${root}: ${strays.join(", ")}`;
  }

  const sorted = scans.flatMap(({ files, scan }) =>
    scan.new
      ? files.filter((id) =>
          entries.some(({ files: named, finding }) => named.includes(id) && finding.before),
        )
      : [],
  );

  if (sorted.length > 0) {
    return `These pictures are new screens with a finding marked "before": true: ${sorted.join(", ")}. No before picture shows a new screen, so every finding on it is this change's.`;
  }

  const uncounted = scans.flatMap(({ files, scan }) =>
    scan.freeLines.length > 1
      ? files.filter(
          (id) =>
            !held.includes(id) &&
            !entries.some(({ files: named, finding }) => named.includes(id) && isV3(finding)),
        )
      : [],
  );

  return uncounted.length > 0
    ? `These pictures count two or more free lines with no V3 finding: ${uncounted.join(", ")}. Write the finding, or count again.`
    : undefined;
}

function isV3({ rule }: Finding): boolean {
  return /^V3\b/iu.test(rule?.trim() ?? "");
}

/**
 * Records a read on every after picture under `root` that owes one, each with the findings and the
 * scan answer that name it, matched by the picture the reader named and never by its bytes. A
 * retake's read answers each finding its sheet listed, so the reader who saw the retake closes a
 * fix, whatever order the builder resolved and retook in.
 */
export async function recordReads({
  answers = { gone: [], still: [] },
  by,
  entries,
  repository,
  root,
  scans = [],
}: {
  answers?: Answers;
  by: string;
  entries: ReadFinding[];
  repository?: string;
  root: string;
  scans?: ReadScan[];
}): Promise<{ already: number; read: number }> {
  if (!by.trim()) {
    throw new Error("Say who read the pictures with --by.");
  }

  const pictures = await readablePictures(root);
  const owed = await owedReads(pictures);
  const { unread } = owed;
  const known = new Set(unread.map(({ id }) => id));
  const strays = entries.flatMap(({ files }) => files.filter((file) => !known.has(file)));

  if (strays.length > 0) {
    throw new Error(
      `These findings name no unread after picture under ${root}: ${strays.join(", ")}`,
    );
  }

  const answerProblem =
    answersProblem({ answers, entries, unread }) ??
    (await hiddenProblem({
      answers,
      history: historyOf(repository ?? root),
      repository: repository ?? root,
      unread,
    }));

  if (answerProblem) {
    throw new Error(answerProblem);
  }

  const phones = owed.phones.map(({ id }) => id);

  // A V3 finding an earlier read left on the picture, unless it closed as fixed, still counts its lines.
  const held = unread.flatMap(({ id: picture, item }) => {
    const earlier = "retakes" in item ? (item.retakes?.read.findings ?? []) : [];
    const kept = [...earlier, ...(readOf(item)?.findings ?? [])];

    const closes = (finding: Finding) =>
      answerFor(answers, { id: finding.id, picture }) === "gone" ||
      (finding.state === "fixed" && answerFor(answers, { id: finding.id, picture }) !== "still");

    return kept.some((finding) => isV3(finding) && !closes(finding)) ? [picture] : [];
  });

  // A screen read as new stays new through its retakes, so a fix never drops its sketch.
  const stillNew = new Set(
    unread.flatMap(({ id, item }) =>
      "retakes" in item && item.retakes?.read.scan?.new ? [id] : [],
    ),
  );

  const scanAnswers = scans.flatMap(({ files, scan }) =>
    files.map((id) => ({ files: [id], scan: { ...scan, new: scan.new || stillNew.has(id) } })),
  );

  const problem = scanProblem({ entries, held, phones, root, scans: scanAnswers });

  if (problem) {
    throw new Error(problem);
  }

  const at = new Date().toISOString();

  await Promise.all(
    [...Map.groupBy(unread, (picture) => picture.folder)].map(async ([folder, list]) => {
      const named = new Map(list.map((picture) => [picture.item.file, picture.id]));
      const items = (await readManifest(folder)) ?? [];

      const updated = await Promise.all(
        items.map(async (item) => {
          const id = named.get(item.file);

          if (id === undefined) {
            return item;
          }

          // A finding leaves a record only through resolve or a retake's answers, so a read
          // replacing one keeps it, and a read of a retake keeps the findings of the read it
          // retakes. One the reader reports again is open again, whatever closed it.
          const retakes = "retakes" in item ? item.retakes : undefined;
          const unnamed = "read" in item ? (item.read?.findings ?? []) : [];
          const checked = checkedRetake(item)?.findings.filter(isAsked) ?? [];

          const fixedBy =
            checked.length > 0 && "build" in item
              ? await fixingCommit(item, repository ?? root)
              : "";

          const kept = [
            ...(retakes?.read.findings ?? []).map((finding) =>
              answerFinding({
                answer: answerFor(answers, { id: finding.id, picture: id }),
                finding,
                fixedBy,
              }),
            ),
            ...unnamed,
          ];

          const added = entries.flatMap(({ files, finding }) =>
            files.includes(id) ? [finding] : [],
          );

          // A check of the fixes that found one still there, or a new one, means another round.
          const unfixed =
            checked.length > 0 &&
            (added.length > 0 ||
              checked.some(
                ({ id: one }) => answerFor(answers, { id: one, picture: id }) === "still",
              ));

          const findings = [...new Map([...kept, ...added].map((one) => [one.id, one])).values()];
          const scan = scanAnswers.find(({ files }) => files.includes(id))?.scan;

          const read: Read = {
            at,
            by,
            findings,
            ...(retakes?.file && { retake: true }),
            ...(scan && { scan }),
            ...(unfixed && { unfixed: true }),
          };

          return { ...item, read };
        }),
      );

      await writeManifest(folder, updated);
    }),
  );

  return { already: pictures.length - unread.length, read: unread.length };
}

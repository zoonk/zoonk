import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { CliError, EXIT_CODES, usageError } from "./errors.ts";
import { type ApiRequest, parseJson } from "./http.ts";
import { proposalNote } from "./notes.ts";

const PATH = "/staff/drawn-lessons";
/** A picture's own name becomes a file's, so it holds nothing that could name another folder. */
const PICTURE_NAME = /^[\da-z-]+$/u;

const FILES = {
  lesson: "lesson.json",
  parts: "parts.json",
  program: "drawing.tsx",
  words: "words.json",
} as const;

export type DrawingsCommand = { name: "drawings" } & (
  | { action: "check"; folder: string }
  | { action: "get"; lessonId: string; out: string }
  | { action: "propose"; folders: string[] }
);

type SendRequest = (request: ApiRequest) => Promise<Record<string, unknown>>;

function toJsonText(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** Writes a check's pictures in a folder of their own, in place of the last ones and nothing else. */
function writePictures(folder: string, pictures: unknown): string[] {
  mkdirSync(folder, { recursive: true });

  readdirSync(folder)
    .filter((name) => name.endsWith(".png"))
    .forEach((name) => rmSync(join(folder, name)));

  return (Array.isArray(pictures) ? pictures : []).map((picture: unknown) => {
    if (
      !isJsonObject(picture) ||
      typeof picture.name !== "string" ||
      !PICTURE_NAME.test(picture.name) ||
      typeof picture.png !== "string"
    ) {
      throw new CliError("Unexpected response for a lesson's pictures.");
    }

    const file = join(folder, `${picture.name}.png`);
    writeFileSync(file, Buffer.from(picture.png, "base64"));
    return file;
  });
}

function readFile(folder: string, name: string): string {
  const path = join(folder, name);

  try {
    return readFileSync(path, "utf8");
  } catch {
    throw usageError(`Can't read ${path}. Run "staff drawings get" to write the lesson's files.`);
  }
}

function readObject(folder: string, name: string): Record<string, unknown> {
  const value = parseJson(readFile(folder, name));

  if (!isJsonObject(value)) {
    throw usageError(`${join(folder, name)} must hold one JSON object.`);
  }

  return value;
}

function readEdited(folder: string) {
  const parts = parseJson(readFile(folder, FILES.parts));

  return {
    lesson: readObject(folder, FILES.lesson),
    parts,
    program: readFile(folder, FILES.program),
    words: readObject(folder, FILES.words),
  };
}

async function getDrawing({
  lessonId,
  out,
  send,
}: {
  lessonId: string;
  out: string;
  send: SendRequest;
}) {
  if (existsSync(out) && readdirSync(out).length > 0) {
    throw usageError(`${out} already holds files. Name a new or empty folder.`);
  }

  const body = await send({ method: "GET", path: `${PATH}/${encodeURIComponent(lessonId)}` });
  const { language, parts, pictures, problems, program, title, version, words } = body;

  if (typeof program !== "string" || !isJsonObject(words)) {
    throw new CliError("Unexpected response for a drawn lesson.");
  }

  const shown = writePictures(join(out, "before"), pictures);
  const lesson = { language, lessonId, title, version };

  const files = Object.entries({
    [FILES.lesson]: toJsonText({ ...lesson, reason: "" }),
    [FILES.parts]: toJsonText(parts),
    [FILES.program]: `${program}\n`,
    [FILES.words]: toJsonText(words),
  }).map(([name, text]) => {
    const file = join(out, name);
    writeFileSync(file, text);
    return file;
  });

  return { ...lesson, files, pictures: shown, problems };
}

async function checkDrawing({ folder, send }: { folder: string; send: SendRequest }) {
  const { lesson, parts, program, words } = readEdited(folder);

  const { pictures, problems } = await send({
    body: { lessonId: lesson.lessonId, parts, program: program.trimEnd(), words },
    method: "POST",
    path: `${PATH}/check`,
  });

  return { pictures: writePictures(join(folder, "after"), pictures), problems };
}

function toFix(folder: string) {
  const { lesson, parts, program, words } = readEdited(folder);
  const { feedbackId, lessonId, reason, version } = lesson;

  if (typeof reason !== "string" || !reason.trim()) {
    throw usageError(
      `Say why in ${join(folder, FILES.lesson)}: "reason" is what the person who approves it reads first.`,
    );
  }

  const setDrawing = { parts, program: program.trimEnd(), version, words };

  return {
    changes: [{ id: lessonId, model: "Lesson", setDrawing }],
    ...(feedbackId !== undefined && { feedbackId }),
    reason,
  };
}

async function proposeDrawings({
  folders,
  log,
  send,
}: {
  folders: readonly string[];
  log: (line: string) => void;
  send: SendRequest;
}) {
  const fixes = folders.map((folder) => toFix(folder));

  const body = await send({
    body: { fixes, reason: fixes.map(({ reason }) => reason)[0] },
    method: "POST",
    path: "/staff/content-fixes",
  });

  log(proposalNote(body));

  // Every screen before and after is on the review page; here they'd bury the link.
  const proposed = (Array.isArray(body.fixes) ? body.fixes : []).map((fix: unknown) =>
    isJsonObject(fix)
      ? { effects: fix.effects, id: fix.id, lessonId: fix.unitId, reviewUrl: fix.reviewUrl }
      : fix,
  );

  return { batchId: body.batchId, fixes: proposed, reviewUrl: body.reviewUrl };
}

function isBroken(problems: unknown): boolean {
  return isJsonObject(problems) && Array.isArray(problems.broken) && problems.broken.length > 0;
}

/**
 * A drawn lesson as files: its drawing's program, its words and which parts of it stand for it when
 * it's small. Checking writes how the edited lesson looks beside how it looked.
 */
export async function runDrawings({
  command,
  log = (line) => process.stderr.write(`${line}\n`),
  print,
  send,
}: {
  command: DrawingsCommand;
  log?: (line: string) => void;
  print: (body: unknown) => void;
  send: SendRequest;
}): Promise<void> {
  if (command.action === "get") {
    print(await getDrawing({ ...command, send }));
    return;
  }

  if (command.action === "propose") {
    print(await proposeDrawings({ ...command, log, send }));
    return;
  }

  const checked = await checkDrawing({ ...command, send });
  print(checked);

  if (isBroken(checked.problems)) {
    throw new CliError(
      `${command.folder} can't be proposed yet: fix what's broken and check it again.`,
      EXIT_CODES.usage,
    );
  }
}

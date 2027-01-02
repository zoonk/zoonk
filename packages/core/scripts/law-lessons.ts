import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { closeDatabase } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getDatabaseUrl, isLocalDevelopmentDatabase } from "../../db/src/local-database";
import { findRequirement } from "../src/requirements/requirements";
import { listLawLessons } from "../src/teams/required/_utils/law-lessons";
import { checkDrawnLessons } from "../src/teams/required/lesson-files/check-drawn-lessons";
import { checkLessonFile } from "../src/teams/required/lesson-files/check-lesson-file";
import {
  type LessonFile,
  lessonFileSchema,
  toScreenList,
} from "../src/teams/required/lesson-files/lesson-file";
import { tryLessons } from "../src/teams/required/lesson-files/try-lessons";

const USAGE = `Our lessons on what laws ask, one JSON file for each language of a course: <card id>/<language>.json

  check <file or folder>   Say every problem of every lesson. Nothing is sent.
  pack <file or folder>    Check, then print what a content fix writes of each lesson, for pnpm zoonk staff law-lessons send
  try <file or folder>     Put them in this checkout's own database, to open them in Teams`;

type Read = { file: LessonFile; path: string } | { path: string; problems: string[] };

function listFiles(path: string): string[] {
  if (!statSync(path).isDirectory()) {
    return [path];
  }

  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => join(entry.parentPath, entry.name))
    .toSorted();
}

function parse(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    return error;
  }
}

function read(path: string): Read {
  const content = parse(path);

  if (content instanceof Error) {
    return { path, problems: [content.message] };
  }

  const parsed = lessonFileSchema.safeParse(content);

  return parsed.success
    ? { file: parsed.data, path }
    : {
        path,
        problems: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
      };
}

function findCard({ card: id }: LessonFile) {
  return findRequirement(id);
}

async function problemsOf(found: Read): Promise<string[]> {
  if ("problems" in found) {
    return found.problems;
  }

  const { file, path } = found;
  const card = findCard(file);

  return [
    ...(path.endsWith(join(file.card, `${file.language}.json`))
      ? []
      : [`its place is ${file.card}/${file.language}.json.`]),
    ...(card
      ? [...checkLessonFile(file, card), ...(await checkDrawnLessons(file))]
      : [`card: no course is called "${file.card}". See packages/core/src/requirements/cards.`]),
  ];
}

/** Each lesson by the name its row has, whatever the course's own database calls it. */
function nameLessons(file: LessonFile) {
  const card = findCard(file);
  const named = card ? listLawLessons({ card, language: "en" }) : [];

  return [
    ...file.lessons.map((lesson) => ({ lesson, name: named[lesson.lesson - 1] })),
    { lesson: file.questions, name: named.at(-1) },
  ].flatMap(({ lesson, name }) =>
    name
      ? [
          {
            identityKey: name.identityKey,
            ...("drawn" in lesson ? { drawn: lesson.drawn } : toScreenList(lesson)),
          },
        ]
      : [],
  );
}

function pack(reads: readonly Read[]) {
  return reads.flatMap((found) =>
    "file" in found
      ? [{ card: found.file.card, language: found.file.language, lessons: nameLessons(found.file) }]
      : [],
  );
}

async function check(reads: readonly Read[]): Promise<boolean> {
  const checked = await Promise.all(
    reads.map(async (found) => ({ path: found.path, problems: await problemsOf(found) })),
  );

  for (const { path, problems } of checked) {
    process.stderr.write(
      problems.length > 0
        ? `${path}\n${problems.map((problem) => `  ${problem}\n`).join("")}`
        : `${path}: nothing to fix\n`,
    );
  }

  return checked.every(({ problems }) => problems.length === 0);
}

async function run(): Promise<boolean> {
  const [command, path] = process.argv.slice(2).filter((argument) => argument !== "--");

  if (!command || !path || !["check", "pack", "try"].includes(command)) {
    process.stderr.write(`${USAGE}\n`);
    return false;
  }

  // pnpm runs a package's script in its own folder, and the path is from where it was typed.
  const reads = listFiles(resolve(process.env.INIT_CWD ?? ".", path)).map((file) => read(file));

  if (!(await check(reads))) {
    return false;
  }

  if (command === "pack") {
    process.stdout.write(`${JSON.stringify(pack(reads))}\n`);
  }

  if (command === "try") {
    if (!isLocalDevelopmentDatabase(getDatabaseUrl())) {
      throw new Error("This writes only to a development database on this machine.");
    }

    process.stderr.write(`${String(await tryLessons(pack(reads)))} lessons to open in Teams\n`);
  }

  return true;
}

const { data: isDone, error } = await safeAsync(run);

if (error) {
  process.stderr.write(`${error.message}\n`);
}

await closeDatabase();
process.exitCode = isDone ? 0 : 1;

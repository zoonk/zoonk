import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { parseInvocation } from "./args.ts";
import { runDrawings } from "./drawings.ts";
import { EXIT_CODES } from "./errors.ts";

const LESSON_ID = "671c128e-e332-40e0-9a95-76ebd755e68c";

const LESSON = {
  language: "pt",
  parts: null,
  pictures: [{ name: "03-still", png: Buffer.from("one").toString("base64") }],
  problems: { broken: [], found: [], weak: [] },
  program: "tool({ start: { at: 0 } });",
  title: "Marés",
  version: 4,
  words: { title: "Marés" },
};

/** A new folder's path, gone after the test. */
function lessonFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), "zoonk-drawings-"));
  onTestFinished(() => rmSync(folder, { force: true, recursive: true }));
  return join(folder, "mares");
}

function runner(answer: Record<string, unknown>) {
  const send = vi.fn().mockResolvedValue(answer);
  const print = vi.fn();

  const run = (...argv: string[]) => {
    const { command } = parseInvocation(["staff", "drawings", ...argv]);

    if (command.name !== "drawings") {
      throw new Error("Expected a drawings command.");
    }

    return runDrawings({ command, log: () => null, print, send });
  };

  return { print, run, send };
}

function getLesson(lesson: string) {
  return runner(LESSON).run("get", LESSON_ID, "--out", lesson);
}

function editLesson(lesson: string, edit: object) {
  const file = join(lesson, "lesson.json");
  const saved: unknown = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify({ ...(isJsonObject(saved) && saved), ...edit }));
}

describe(runDrawings, () => {
  it("writes a lesson's files once, and sends them back as they were when nothing is edited", async () => {
    const lesson = lessonFolder();
    await getLesson(lesson);

    expect(readFileSync(join(lesson, "before", "03-still.png"), "utf8")).toBe("one");

    await expect(getLesson(lesson)).rejects.toMatchObject({ exitCode: EXIT_CODES.usage });

    const { run, send } = runner({ pictures: LESSON.pictures, problems: LESSON.problems });
    await run("check", lesson);

    expect(send).toHaveBeenCalledExactlyOnceWith({
      body: { lessonId: LESSON_ID, parts: null, program: LESSON.program, words: LESSON.words },
      method: "POST",
      path: "/staff/drawn-lessons/check",
    });

    expect(existsSync(join(lesson, "after", "03-still.png"))).toBe(true);
  });

  it("ends as a mistake to correct while the lesson is broken, after saying what's broken", async () => {
    const lesson = lessonFolder();
    await getLesson(lesson);
    const problems = { broken: ["it doesn't run"], found: [], weak: [] };
    const { print, run } = runner({ pictures: [], problems });

    await expect(run("check", lesson)).rejects.toMatchObject({ exitCode: EXIT_CODES.usage });
    expect(print).toHaveBeenCalledExactlyOnceWith({ pictures: [], problems });
  });

  it("proposes each folder's lesson from the version it was read at, for the reason it gives", async () => {
    const lesson = lessonFolder();
    await getLesson(lesson);

    const { print, run, send } = runner({
      batchId: "batch",
      fixes: [{ changes: ["every screen"], effects: [], id: "fix", reviewUrl: "url", unitId: "x" }],
      reviewUrl: "batch-url",
    });

    await expect(run("propose", lesson)).rejects.toThrow("Say why");
    expect(send).not.toHaveBeenCalled();

    editLesson(lesson, { reason: "The Moon pulls, the Sun helps." });
    await run("propose", lesson);

    const setDrawing = { parts: null, program: LESSON.program, version: 4, words: LESSON.words };

    expect(send).toHaveBeenCalledExactlyOnceWith({
      body: {
        fixes: [
          {
            changes: [{ id: LESSON_ID, model: "Lesson", setDrawing }],
            reason: "The Moon pulls, the Sun helps.",
          },
        ],
        reason: "The Moon pulls, the Sun helps.",
      },
      method: "POST",
      path: "/staff/content-fixes",
    });

    expect(print).toHaveBeenCalledExactlyOnceWith({
      batchId: "batch",
      fixes: [{ effects: [], id: "fix", lessonId: "x", reviewUrl: "url" }],
      reviewUrl: "batch-url",
    });
  });

  it("writes no picture outside its folder", async () => {
    const pictures = [{ name: "../../escaped", png: "" }];

    await expect(
      runner({ ...LESSON, pictures }).run("get", LESSON_ID, "--out", lessonFolder()),
    ).rejects.toThrow("Unexpected response");
  });
});

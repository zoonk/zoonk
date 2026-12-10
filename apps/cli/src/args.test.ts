import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseInvocation } from "./args.ts";
import { EXIT_CODES } from "./errors.ts";

function sentRequest(argv: string[]) {
  const { command } = parseInvocation(argv);

  if (command.name !== "request") {
    return command;
  }

  const sentJson = JSON.stringify(command.request);
  const sent: unknown = JSON.parse(sentJson);

  return sent;
}

describe(parseInvocation, () => {
  it("starts the release exam wording sweep as a staff job", () => {
    expect(sentRequest(["staff", "word-exams"])).toStrictEqual({
      body: {},
      method: "POST",
      path: "/staff/exam-wording-jobs",
    });
  });

  it("previews an exam goal repair by default and sends one answer", () => {
    expect(sentRequest(["staff", "repair-exam-goal", "goal-1", "--country", "ca"])).toStrictEqual({
      body: { apply: false, country: "CA", goalId: "goal-1" },
      method: "POST",
      path: "/staff/exam-goal-repair",
    });

    expect(
      sentRequest([
        "staff",
        "repair-exam-goal",
        "goal-1",
        "--choice",
        "Discipline = Mechanical",
        "--apply",
      ]),
    ).toStrictEqual({
      body: {
        apply: true,
        choice: { group: "Discipline", subjects: ["Mechanical"] },
        goalId: "goal-1",
      },
      method: "POST",
      path: "/staff/exam-goal-repair",
    });

    expect(
      sentRequest(["staff", "repair-exam-goal", "goal-1", "--paper", "ЕГЭ по физике"]),
    ).toStrictEqual({
      body: { apply: false, goalId: "goal-1", paper: "ЕГЭ по физике" },
      method: "POST",
      path: "/staff/exam-goal-repair",
    });
  });

  it("previews a goal breadth repair by default and refuses an unknown breadth", () => {
    expect(
      sentRequest(["staff", "repair-goal-breadth", "goal-1", "--breadth", "bounded"]),
    ).toStrictEqual({
      body: { apply: false, breadth: "bounded", goalId: "goal-1" },
      method: "POST",
      path: "/staff/goal-breadth-repair",
    });

    expect(
      sentRequest(["staff", "repair-goal-breadth", "goal-1", "--breadth", "field", "--apply"]),
    ).toStrictEqual({
      body: { apply: true, breadth: "field", goalId: "goal-1" },
      method: "POST",
      path: "/staff/goal-breadth-repair",
    });

    expect(() => parseInvocation(["staff", "repair-goal-breadth", "goal-1"])).toThrow(
      "--breadth bounded or --breadth field",
    );

    expect(() =>
      parseInvocation(["staff", "repair-goal-breadth", "goal-1", "--breadth", "topic"]),
    ).toThrow("--breadth bounded or --breadth field");
  });

  it.each([
    ["repair-goal-opening", "/staff/goal-opening-repair"],
    ["repair-language-bands", "/staff/language-bands-repair"],
    ["repair-language-start", "/staff/language-start-repair"],
    ["repair-warm-up", "/staff/warm-up-repair"],
  ])("previews %s by default and applies it with --apply", (command, path) => {
    expect(sentRequest(["staff", command, "goal-1"])).toStrictEqual({
      body: { apply: false, goalId: "goal-1" },
      method: "POST",
      path,
    });

    expect(sentRequest(["staff", command, "goal-1", "--apply"])).toStrictEqual({
      body: { apply: true, goalId: "goal-1" },
      method: "POST",
      path,
    });
  });

  it("sends every language's example mind maps with their picture's path, previewing by default", () => {
    const sent = sentRequest(["staff", "seed-example-maps"]);

    expect(sent).toMatchObject({
      body: {
        apply: false,
        maps: expect.arrayContaining([
          {
            key: "atom",
            language: "en",
            picture: { height: 1024, path: "/marketing/mind-maps/en-atom.webp", width: 1024 },
            structure: expect.objectContaining({ title: expect.any(String) }),
          },
          expect.objectContaining({ key: "percent", language: "ko" }),
        ]),
      },
      method: "POST",
      path: "/staff/mind-map-examples",
    });

    expect(sentRequest(["staff", "seed-example-maps", "--apply"])).toMatchObject({
      body: { apply: true },
    });
  });

  it("refuses an exam goal repair that names no answer or two", () => {
    expect(() => parseInvocation(["staff", "repair-exam-goal", "goal-1"])).toThrow(
      "one of --country, --choice or --paper",
    );

    expect(() =>
      parseInvocation([
        "staff",
        "repair-exam-goal",
        "goal-1",
        "--country",
        "CA",
        "--choice",
        "Discipline=Mechanical",
      ]),
    ).toThrow("one of --country, --choice or --paper");

    expect(() =>
      parseInvocation(["staff", "repair-exam-goal", "goal-1", "--country", "RU", "--paper", "ЕГЭ"]),
    ).toThrow("one of --country, --choice or --paper");

    expect(() =>
      parseInvocation(["staff", "repair-exam-goal", "goal-1", "--choice", "Mechanical"]),
    ).toThrow("<group>=<option>");
  });

  it("previews writing repair by default and sends the cursor when explicitly applying", () => {
    expect(sentRequest(["staff", "repair-writing", "blueprints"])).toStrictEqual({
      body: { apply: false, phase: "blueprints" },
      method: "POST",
      path: "/staff/writing-repair",
    });

    expect(
      sentRequest(["staff", "repair-writing", "learners", "--apply", "--after", "cursor"]),
    ).toStrictEqual({
      body: { after: "cursor", apply: true, phase: "learners" },
      method: "POST",
      path: "/staff/writing-repair",
    });
  });

  it("sends a fix file's proposal, a revert's reason and a withdrawal to their staff routes", () => {
    const folder = mkdtempSync(join(tmpdir(), "zoonk-cli-fix-"));
    const file = join(folder, "fix.json");

    const proposal = {
      changes: [{ id: "x", model: "Lesson", set: { title: "Fractions" } }],
      reason: "Typo.",
    };

    writeFileSync(file, JSON.stringify(proposal));

    expect(sentRequest(["staff", "fixes", "propose", file])).toStrictEqual({
      body: proposal,
      method: "POST",
      path: "/staff/content-fixes",
    });

    expect(parseInvocation(["staff", "fixes", "propose", "--check", file]).command).toStrictEqual({
      name: "request",
      request: { body: proposal, method: "POST", path: "/staff/content-fixes/check" },
      shape: undefined,
    });

    expect(
      sentRequest(["staff", "fixes", "revert", "fix-1", "--reason", "Wrong fix."]),
    ).toStrictEqual({
      body: { fixId: "fix-1", reason: "Wrong fix." },
      method: "POST",
      path: "/staff/content-fixes/revert",
    });

    expect(
      sentRequest(["staff", "fixes", "revert", "--batch", "batch-1", "--reason", "Wrong batch."]),
    ).toStrictEqual({
      body: { batchId: "batch-1", reason: "Wrong batch." },
      method: "POST",
      path: "/staff/content-fixes/revert",
    });

    expect(sentRequest(["staff", "fixes", "withdraw", "fix-1"])).toStrictEqual({
      body: { fixId: "fix-1" },
      method: "POST",
      path: "/staff/content-fixes/withdraw",
    });

    expect(sentRequest(["staff", "fixes", "withdraw", "--batch", "batch-1"])).toStrictEqual({
      body: { batchId: "batch-1" },
      method: "POST",
      path: "/staff/content-fixes/withdraw",
    });
  });

  it("puts the lesson id in a single URL segment", () => {
    expect(sentRequest(["staff", "lesson", "bad/id"])).toStrictEqual({
      method: "GET",
      path: "/staff/lessons/bad%2Fid",
    });
  });

  it.each([
    [["staff", "fixes", "revert", "fix-1"], "--reason"],
    [["staff", "fixes", "revert", "fix-1", "--batch", "b", "--reason", "x"], "--batch <batchId>"],
    [["staff", "fixes", "revert", "--reason", "x"], "--batch <batchId>"],
  ])("refuses %j before sending anything", (argv, message) => {
    expect(() => parseInvocation(argv)).toThrow(
      expect.objectContaining({
        exitCode: EXIT_CODES.usage,
        message: expect.stringContaining(message),
      }),
    );
  });
});

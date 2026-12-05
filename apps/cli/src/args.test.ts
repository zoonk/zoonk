import { randomUUID } from "node:crypto";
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
  it("requests repair authority only on an explicit login", () => {
    expect(parseInvocation(["login"]).command).toStrictEqual({ name: "login" });

    expect(parseInvocation(["login", "--repair"]).command).toStrictEqual({
      name: "login",
      repair: true,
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
    ["repair-language-bands", "/staff/language-bands-repair"],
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

  it("counts untagged skills by default and starts tagging them with --apply", () => {
    expect(sentRequest(["staff", "tag-skills"])).toStrictEqual({
      body: { apply: false },
      method: "POST",
      path: "/staff/skill-tags-backfill",
    });

    expect(sentRequest(["staff", "tag-skills", "--apply"])).toStrictEqual({
      body: { apply: true },
      method: "POST",
      path: "/staff/skill-tags-backfill",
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

  it("starts a clip audit for the requested cutoff and output folder", () => {
    expect(
      parseInvocation([
        "staff",
        "audit-clips",
        "sentences",
        "--voiced-before",
        "2026-11-27",
        "--out",
        "audit",
      ]).command,
    ).toStrictEqual({
      kind: "sentences",
      name: "auditClips",
      out: "audit",
      voicedBefore: "2026-11-27",
    });
  });

  it("drafts the activities of the lessons it names, from the command or a file", () => {
    const file = join(mkdtempSync(join(tmpdir(), "zoonk-cli-")), "lessons.txt");
    const [first, second] = [randomUUID(), randomUUID()];
    writeFileSync(file, `${JSON.stringify([second])}\n`);

    expect(
      parseInvocation(["staff", "lesson-activities", first, "--ids-file", file, "--out", "drafts"])
        .command,
    ).toStrictEqual({ lessonIds: [first, second], name: "lessonActivities", out: "drafts" });

    expect(
      parseInvocation(["staff", "lesson-activities", "--resume", "job-1", "--out", "drafts"])
        .command,
    ).toStrictEqual({ jobId: "job-1", name: "lessonActivities", out: "drafts" });
  });

  it.each([
    [["staff", "lesson-activities", "lesson-1"]],
    [["staff", "lesson-activities", "--out", "drafts"]],
    [["staff", "lesson-activities", "lesson-1", "--resume", "job-1", "--out", "drafts"]],
  ])("refuses %j before making a request", (argv) => {
    expect(() => parseInvocation(argv)).toThrow(
      expect.objectContaining({ exitCode: EXIT_CODES.usage }),
    );
  });

  it.each([
    ["staff", "audit-clips", "speech", "--out", "audit", "--voiced-before", "2026-11-27"],
    ["staff", "audit-clips", "words", "--voiced-before", "2026-11-27"],
    ["staff", "audit-clips", "words", "--out", "audit", "--after", "cursor"],
  ])("refuses unsupported or incomplete audit arguments %j", (...argv) => {
    expect(() => parseInvocation(argv)).toThrow(
      expect.objectContaining({ exitCode: EXIT_CODES.usage }),
    );
  });

  it("turns list filters into the request body", () => {
    expect(
      sentRequest([
        "staff",
        "list",
        "Goal",
        "--where",
        "userId eq 0b5e1c1a-1f0e-4f5e-9d37-6c2f3a1b9e10",
        "--where",
        "status in active, paused",
        "--where",
        "archivedAt isNull",
        "--where",
        "title eq Learn Portuguese",
        "--order",
        "createdAt:desc",
        "--limit",
        "5",
        "--offset",
        "10",
      ]),
    ).toStrictEqual({
      body: {
        limit: 5,
        model: "Goal",
        offset: 10,
        orderBy: { direction: "desc", field: "createdAt" },
        where: [
          { field: "userId", op: "eq", value: "0b5e1c1a-1f0e-4f5e-9d37-6c2f3a1b9e10" },
          { field: "status", op: "in", value: ["active", "paused"] },
          { field: "archivedAt", op: "isNull" },
          { field: "title", op: "eq", value: "Learn Portuguese" },
        ],
      },
      method: "POST",
      path: "/staff/records/list",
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
    [["staff", "fixes", "propose", "/no/such/fix.json"], "Can't read"],
    [["staff", "fixes", "propose", "--check"], "takes 1 argument"],
    [["staff", "fixes", "revert", "fix-1", "--check"], "no --check option"],
    [["staff", "lesson"], "takes 1 argument"],
    [["staff", "fixes", "revert", "fix-1"], "--reason"],
    [["staff", "fixes", "revert", "fix-1", "--batch", "b", "--reason", "x"], "--batch <batchId>"],
    [["staff", "fixes", "revert", "--reason", "x"], "--batch <batchId>"],
    [["staff", "fixes", "withdraw"], "--batch <batchId>"],
    [["staff", "fixes", "withdraw", "fix-1", "--reason", "x"], "no --reason option"],
  ])("refuses %j before sending anything", (argv, message) => {
    expect(() => parseInvocation(argv)).toThrow(
      expect.objectContaining({
        exitCode: EXIT_CODES.usage,
        message: expect.stringContaining(message),
      }),
    );
  });

  it("maps each command to its staff route", () => {
    expect(sentRequest(["whoami"])).toStrictEqual({ method: "GET", path: "/staff/me" });

    expect(sentRequest(["staff", "models"])).toStrictEqual({
      method: "GET",
      path: "/staff/models",
    });

    expect(sentRequest(["staff", "users", "find", "ana@example.com"])).toStrictEqual({
      body: { query: "ana@example.com" },
      method: "POST",
      path: "/staff/users/find",
    });

    expect(sentRequest(["staff", "users", "search", "ana", "lima", "--limit", "3"])).toStrictEqual({
      body: { limit: 3, query: "ana lima" },
      method: "POST",
      path: "/staff/users/search",
    });

    expect(sentRequest(["staff", "get", "Goal", "abc"])).toStrictEqual({
      body: { id: "abc", model: "Goal" },
      method: "POST",
      path: "/staff/records/get",
    });

    expect(sentRequest(["staff", "count", "Goal", "--where", "userId eq abc"])).toStrictEqual({
      body: { model: "Goal", where: [{ field: "userId", op: "eq", value: "abc" }] },
      method: "POST",
      path: "/staff/records/count",
    });
  });

  it("counts per value of one field", () => {
    expect(
      sentRequest([
        "staff",
        "count",
        "StudySessionBlock",
        "--by",
        "lessonId",
        "--where",
        "lessonId in a,b",
        "--limit",
        "1000",
      ]),
    ).toStrictEqual({
      body: {
        by: "lessonId",
        limit: 1000,
        model: "StudySessionBlock",
        where: [{ field: "lessonId", op: "in", value: ["a", "b"] }],
      },
      method: "POST",
      path: "/staff/records/groups",
    });

    expect(sentRequest(["staff", "count", "AiCall", "--sum", "costUsd"])).toStrictEqual({
      body: { model: "AiCall", sum: "costUsd" },
      method: "POST",
      path: "/staff/records/count",
    });

    expect(() => sentRequest(["staff", "count", "Goal", "--limit", "5"])).toThrow(
      /--limit and --offset page the groups of --by/u,
    );
  });

  it("keeps a value's spaces after the field and operator", () => {
    expect(sentRequest(["staff", "count", "Goal", "--where", "title eq  Learn  "])).toMatchObject({
      body: { where: [{ field: "title", op: "eq", value: " Learn  " }] },
    });
  });

  it("keeps what to print beside the request", () => {
    expect(parseInvocation(["staff", "models", "Goal", "Plan"]).command).toMatchObject({
      shape: { kind: "models", names: ["Goal", "Plan"] },
    });
  });

  it.each([
    [["staff", "list", "Goal", "--fields", "id, status,createdAt"]],
    [["staff", "get", "Goal", "g1", "--fields", "id, status,createdAt"]],
  ])("asks the API for only the fields in %j", (argv) => {
    expect(sentRequest(argv)).toMatchObject({ body: { fields: ["id", "status", "createdAt"] } });
  });

  it("reads --api on any command", () => {
    expect(parseInvocation(["logout", "--api", "http://localhost:3001"])).toStrictEqual({
      apiUrl: "http://localhost:3001",
      command: { name: "logout" },
    });
  });

  it.each([
    [["staff", "list", "Goal", "--where", "status like active"]],
    [["staff", "list", "Goal", "--where", "archivedAt isNull yes"]],
    [["staff", "list", "Goal", "--where", "status eq"]],
    [["staff", "list", "Goal", "--limit", "ten"]],
    [["staff", "list", "Goal", "--offset", "9007199254740993"]],
    [["staff", "list", "Goal", "--order", "createdAt:newest"]],
    [["staff", "get", "Goal", "abc", "--where", "id eq abc"]],
    [["staff", "get", "Goal"]],
    [["staff", "users", "search"]],
    [["staff", "drop", "Goal"]],
    [["staff", "list", "Goal", "--unknown"]],
    [["staff", "count", "Goal", "--fields", "id"]],
    [["staff", "list", "Goal", "--fields", ","]],
  ])("rejects %j as wrong usage", (argv) => {
    expect(() => parseInvocation(argv)).toThrow(
      expect.objectContaining({ exitCode: EXIT_CODES.usage }),
    );
  });

  it.each([
    [["staff", "get", "Goal"], "pnpm zoonk staff get <model> <id> [--fields ...]"],
    [["staff", "fixes", "revert"], 'pnpm zoonk staff fixes revert <fixId> --reason "…"\nRun'],
    [
      ["staff", "fixes", "revert", "abc"],
      'needs a reason: pnpm zoonk staff fixes revert <fixId> --reason "…"\nRun',
    ],
    [["staff", "fixes", "withdraw"], "pnpm zoonk staff fixes withdraw <fixId>\nRun"],
    [["staff", "fixes", "withdraw", "--batch"], "--batch needs a value.\nRun"],
    [["staff", "list", "Goal", "--where", "--limit", "3"], "--where needs a value.\nRun"],
    [["whoami", "now"], "pnpm zoonk whoami"],
    [["staff", "list", "Goal", "--unknown"], "Unknown option '--unknown'.\nRun"],
  ])("says how %j should be written", (argv, message) => {
    expect(() => parseInvocation(argv)).toThrow(
      expect.objectContaining({ message: expect.stringContaining(message) }),
    );
  });
});

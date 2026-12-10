import { parseArgs } from "node:util";
import { type AuditClipsCommand, auditClipsCommand } from "./audit-clips.ts";
import { describeParseError, usageError } from "./errors.ts";
import { EXAM_GOAL_ANSWERS, examGoalRepairCommand } from "./exam-goal-repair.ts";
import { exampleMindMapsCommand } from "./example-mind-maps.ts";
import { fixTarget, readJsonObject, requireReason } from "./fix-arguments.ts";
import { goalBreadthRepairCommand } from "./goal-breadth-repair.ts";
import { commandUsage } from "./help.ts";
import { type LessonActivitiesCommand, lessonActivitiesCommand } from "./lesson-activities.ts";
import { type Note, proposalNote, revertNote, withdrawalNote } from "./notes.ts";
import { type OutputShape } from "./output.ts";
import {
  countCommand,
  parseFields,
  parseOrder,
  parseWhereOptions,
  parseWholeNumber,
} from "./query-options.ts";
import { writingRepairCommand } from "./writing-repair.ts";

export type ApiRequest =
  | { method: "GET"; path: string }
  | { body: Record<string, unknown>; method: "POST"; path: string };

export type Command =
  | { name: "help" }
  | { name: "login" }
  | { name: "logout" }
  | AuditClipsCommand
  | { name: "disputedTakes" }
  | LessonActivitiesCommand
  | { name: "request"; note?: Note; request: ApiRequest; shape?: OutputShape };

type RequestCommand = Extract<Command, { name: "request" }>;

type Options = Omit<ReturnType<typeof parseCommandLine>["values"], "api" | "help">;

type CommandSpec = {
  arguments: number | "any" | "at least one";
  build: (args: string[], options: Options) => Command;
  options: (keyof Options)[];
};

export const WHOAMI_REQUEST: ApiRequest = { method: "GET", path: "/staff/me" };

const LONGEST_COMMAND_WORDS = 3;

function get(path: string, shape?: OutputShape): RequestCommand {
  return { name: "request", request: { method: "GET", path }, shape };
}

function post(path: string, body: Record<string, unknown>, shape?: OutputShape): RequestCommand {
  return { name: "request", request: { body, method: "POST", path }, shape };
}

function goalRepair(path: string): CommandSpec {
  return {
    arguments: 1,
    build: ([goalId], { apply }) => post(path, { apply: apply === true, goalId }),
    options: ["apply"],
  };
}

const COMMANDS = new Map<string, CommandSpec>([
  ["login", { arguments: 0, build: () => ({ name: "login" }), options: [] }],
  ["logout", { arguments: 0, build: () => ({ name: "logout" }), options: [] }],
  [
    "whoami",
    { arguments: 0, build: () => ({ name: "request", request: WHOAMI_REQUEST }), options: [] },
  ],
  [
    "staff repair-writing",
    { arguments: 1, build: writingRepairCommand, options: ["after", "apply"] },
  ],
  [
    "staff repair-exam-goal",
    { arguments: 1, build: examGoalRepairCommand, options: ["apply", ...EXAM_GOAL_ANSWERS] },
  ],
  [
    "staff repair-goal-breadth",
    { arguments: 1, build: goalBreadthRepairCommand, options: ["apply", "breadth"] },
  ],
  ["staff repair-goal-opening", goalRepair("/staff/goal-opening-repair")],
  [
    "staff word-exams",
    { arguments: 0, build: () => post("/staff/exam-wording-jobs", {}), options: [] },
  ],
  ["staff repair-language-bands", goalRepair("/staff/language-bands-repair")],
  ["staff repair-language-start", goalRepair("/staff/language-start-repair")],
  ["staff repair-warm-up", goalRepair("/staff/warm-up-repair")],
  ["staff seed-example-maps", { arguments: 0, build: exampleMindMapsCommand, options: ["apply"] }],
  [
    "staff audit-clips",
    { arguments: 1, build: auditClipsCommand, options: ["out", "voiced-before"] },
  ],
  ["staff disputed-takes", { arguments: 0, build: () => ({ name: "disputedTakes" }), options: [] }],
  [
    "staff lesson-activities",
    { arguments: "any", build: lessonActivitiesCommand, options: ["ids-file", "out", "resume"] },
  ],
  [
    "staff lesson-tips",
    {
      arguments: "any",
      build: (args, options) => lessonActivitiesCommand(args, options, "tip"),
      options: ["ids-file", "out", "resume"],
    },
  ],
  [
    "staff models",
    {
      arguments: "any",
      build: (names) => get("/staff/models", { kind: "models", names }),
      options: [],
    },
  ],
  [
    "staff users find",
    { arguments: 1, build: ([query]) => post("/staff/users/find", { query }), options: [] },
  ],
  [
    "staff users search",
    {
      arguments: "at least one",
      build: (words, { limit }) =>
        post("/staff/users/search", {
          limit: parseWholeNumber("limit", limit),
          query: words.join(" "),
        }),
      options: ["limit"],
    },
  ],
  [
    "staff lesson",
    {
      arguments: 1,
      build: ([id = ""]) => get(`/staff/lessons/${encodeURIComponent(id)}`),
      options: [],
    },
  ],
  [
    "staff get",
    {
      arguments: 2,
      build: ([model, id], { fields }) =>
        post("/staff/records/get", { fields: parseFields(fields), id, model }),
      options: ["fields"],
    },
  ],
  [
    "staff list",
    {
      arguments: 1,
      build: ([model], { fields, limit, offset, order, where }) =>
        post("/staff/records/list", {
          fields: parseFields(fields),
          limit: parseWholeNumber("limit", limit),
          model,
          offset: parseWholeNumber("offset", offset),
          orderBy: parseOrder(order),
          where: parseWhereOptions(where),
        }),
      options: ["where", "order", "limit", "offset", "fields"],
    },
  ],
  [
    "staff fixes propose",
    {
      arguments: 1,
      build: ([file = ""], { check }) =>
        check
          ? post("/staff/content-fixes/check", readJsonObject(file))
          : { ...post("/staff/content-fixes", readJsonObject(file)), note: proposalNote },
      options: ["check"],
    },
  ],
  [
    "staff fixes revert",
    {
      arguments: "any",
      build: (args, { batch, reason }) => ({
        ...post("/staff/content-fixes/revert", {
          ...fixTarget({ args, batch, command: "revert" }),
          reason: requireReason(reason),
        }),
        note: revertNote,
      }),
      options: ["batch", "reason"],
    },
  ],
  [
    "staff fixes withdraw",
    {
      arguments: "any",
      build: (args, { batch }) => ({
        ...post("/staff/content-fixes/withdraw", fixTarget({ args, batch, command: "withdraw" })),
        note: withdrawalNote,
      }),
      options: ["batch"],
    },
  ],
  [
    "staff count",
    { arguments: 1, build: countCommand, options: ["where", "by", "limit", "offset", "sum"] },
  ],
]);

function longestCommandName(positionals: string[]): string | undefined {
  return Array.from({ length: LONGEST_COMMAND_WORDS }, (_, index) =>
    positionals.slice(0, LONGEST_COMMAND_WORDS - index).join(" "),
  ).find((candidate) => COMMANDS.has(candidate));
}

function findCommand(positionals: string[]) {
  const name = longestCommandName(positionals);
  const spec = name ? COMMANDS.get(name) : undefined;

  if (!name || !spec) {
    throw usageError(`Unknown command "${positionals.join(" ")}".`);
  }

  return { args: positionals.slice(name.split(" ").length), name, spec };
}

function describeArguments(count: number | "at least one"): string {
  if (count === "at least one") {
    return "at least one argument";
  }

  return count === 1 ? "1 argument" : `${count} arguments`;
}

function checkArguments({ args, name, spec }: { args: string[]; name: string; spec: CommandSpec }) {
  const expected = spec.arguments;

  if (expected === "any") {
    return;
  }

  const fits = expected === "at least one" ? args.length > 0 : args.length === expected;

  if (!fits) {
    throw usageError(`"${name}" takes ${describeArguments(expected)}: ${commandUsage(name)}`);
  }
}

function checkOptions({
  name,
  options,
  spec,
}: {
  name: string;
  options: Options;
  spec: CommandSpec;
}) {
  const unexpected = Object.keys(options).find(
    (option) => !spec.options.some((allowed) => allowed === option),
  );

  if (unexpected) {
    throw usageError(`"${name}" has no --${unexpected} option.`);
  }
}

function parseCommandLine(argv: string[]) {
  try {
    return parseArgs({
      allowPositionals: true,
      args: argv,
      options: {
        after: { type: "string" },
        api: { type: "string" },
        apply: { type: "boolean" },
        batch: { type: "string" },
        breadth: { type: "string" },
        by: { type: "string" },
        check: { type: "boolean" },
        choice: { type: "string" },
        country: { type: "string" },
        fields: { type: "string" },
        help: { short: "h", type: "boolean" },
        "ids-file": { type: "string" },
        limit: { type: "string" },
        offset: { type: "string" },
        order: { type: "string" },
        out: { type: "string" },
        paper: { type: "string" },
        reason: { type: "string" },
        resume: { type: "string" },
        sum: { type: "string" },
        "voiced-before": { type: "string" },
        where: { multiple: true, type: "string" },
      },
    });
  } catch (error) {
    throw usageError(describeParseError(error));
  }
}

export function parseInvocation(argv: string[]): { apiUrl?: string; command: Command } {
  const { positionals, values } = parseCommandLine(argv);
  const { api, help, ...options } = values;

  if (help || positionals.length === 0 || positionals[0] === "help") {
    return { apiUrl: api, command: { name: "help" } };
  }

  const { args, name, spec } = findCommand(positionals);

  checkArguments({ args, name, spec });
  checkOptions({ name, options, spec });

  return { apiUrl: api, command: spec.build(args, options) };
}

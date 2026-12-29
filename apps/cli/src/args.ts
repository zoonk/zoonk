import { parseArgs } from "node:util";
import { DRAWING_COMMANDS } from "./drawing-commands.ts";
import { type DrawingsCommand } from "./drawings.ts";
import { describeParseError, usageError } from "./errors.ts";
import { exampleMindMapsCommand } from "./example-mind-maps.ts";
import { fixTarget, readJsonObject, requireReason } from "./fix-arguments.ts";
import { commandUsage } from "./help.ts";
import { type ApiRequest } from "./http.ts";
import { type LessonActivitiesCommand, lessonActivitiesCommand } from "./lesson-activities.ts";
import { type LoadSchoolsCommand } from "./load-schools.ts";
import { type Note, proposalNote, revertNote, withdrawalNote } from "./notes.ts";
import { shapeModels } from "./output.ts";
import {
  countCommand,
  parseFields,
  parseOrder,
  parseWhereOptions,
  parseWholeNumber,
} from "./query-options.ts";
import { languagePlanSizeRepair } from "./repair-commands.ts";
import { sampleOpeningsCommand } from "./sample-openings.ts";
import {
  findSchoolContent,
  findSchools,
  givePlan,
  loadCurricula,
  loadSchools,
  writeSchoolContent,
} from "./school-commands.ts";

export type Command =
  | { name: "help" }
  | { name: "login" }
  | { name: "logout" }
  | { name: "disputedTakes" }
  | { name: "repair"; apply: boolean; body?: Record<string, unknown>; path: string }
  | DrawingsCommand
  | LessonActivitiesCommand
  | LoadSchoolsCommand
  | {
      name: "request";
      note?: Note;
      request: ApiRequest;
      shape?: (body: Record<string, unknown>) => unknown;
    };

type RequestCommand = Extract<Command, { name: "request" }>;

export type Options = Omit<ReturnType<typeof parseCommandLine>["values"], "api" | "help">;

export type CommandSpec = {
  arguments: number | "any" | "at least one";
  build: (args: string[], options: Options) => Command;
  options: (keyof Options)[];
};

export const WHOAMI_REQUEST: ApiRequest = { method: "GET", path: "/staff/me" };

const LONGEST_COMMAND_WORDS = 3;

function get(path: string): RequestCommand {
  return { name: "request", request: { method: "GET", path } };
}

function post(path: string, body: Record<string, unknown>): RequestCommand {
  return { name: "request", request: { body, method: "POST", path } };
}

const COMMANDS = new Map<string, CommandSpec>([
  ["login", { arguments: 0, build: () => ({ name: "login" }), options: [] }],
  ["logout", { arguments: 0, build: () => ({ name: "logout" }), options: [] }],
  [
    "whoami",
    { arguments: 0, build: () => ({ name: "request", request: WHOAMI_REQUEST }), options: [] },
  ],
  ["staff seed-example-maps", { arguments: 0, build: exampleMindMapsCommand, options: ["apply"] }],
  ["staff disputed-takes", { arguments: 0, build: () => ({ name: "disputedTakes" }), options: [] }],
  [
    "staff repair-birth-year",
    {
      arguments: 1,
      build: ([userId], { apply }) =>
        post("/staff/birth-year-repair", { apply: apply === true, userId }),
      options: ["apply"],
    },
  ],
  [
    "staff repair-exam-reading",
    {
      arguments: 1,
      build: ([examBlueprintId], { apply }) =>
        post("/staff/exam-reading-repair", { apply: apply === true, examBlueprintId }),
      options: ["apply"],
    },
  ],
  [
    "staff repair-language-plan-sizes",
    { arguments: "any", build: languagePlanSizeRepair, options: ["apply", "graph"] },
  ],
  [
    "staff write-sample-openings",
    { arguments: "any", build: sampleOpeningsCommand, options: ["apply"] },
  ],
  ["staff load-curricula", { arguments: "any", build: loadCurricula, options: ["apply"] }],
  ["staff load-schools", { arguments: "any", build: loadSchools, options: ["apply"] }],
  ["staff school-content", { arguments: 1, build: findSchoolContent, options: [] }],
  [
    "staff write-school-content",
    { arguments: "any", build: writeSchoolContent, options: ["apply"] },
  ],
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
      build: (names) => ({ ...get("/staff/models"), shape: (body) => shapeModels(body, names) }),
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
  ...DRAWING_COMMANDS,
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
  ["staff schools", { arguments: "any", build: findSchools, options: [] }],
  ["staff give-plan", { arguments: 1, build: givePlan, options: [] }],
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
        api: { type: "string" },
        apply: { type: "boolean" },
        batch: { type: "string" },
        by: { type: "string" },
        check: { type: "boolean" },
        fields: { type: "string" },
        graph: { type: "string" },
        help: { short: "h", type: "boolean" },
        "ids-file": { type: "string" },
        limit: { type: "string" },
        offset: { type: "string" },
        order: { type: "string" },
        out: { type: "string" },
        reason: { type: "string" },
        resume: { type: "string" },
        sum: { type: "string" },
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

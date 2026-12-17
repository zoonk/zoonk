import { parseArgs } from "node:util";
import { describeParseError, usageError } from "./errors.ts";
import { exampleMindMapsCommand } from "./example-mind-maps.ts";
import { fixTarget, readJsonObject, requireReason } from "./fix-arguments.ts";
import { commandUsage } from "./help.ts";
import { type LessonActivitiesCommand, lessonActivitiesCommand } from "./lesson-activities.ts";
import {
  type Note,
  proposalNote,
  revertNote,
  sampleOpeningsNote,
  withdrawalNote,
} from "./notes.ts";
import { type OutputShape } from "./output.ts";
import {
  countCommand,
  parseFields,
  parseOrder,
  parseWhereOptions,
  parseWholeNumber,
} from "./query-options.ts";

export type ApiRequest =
  | { method: "GET"; path: string }
  | { body: Record<string, unknown>; method: "POST"; path: string };

export type Command =
  | { name: "help" }
  | { name: "login" }
  | { name: "logout" }
  | { name: "disputedTakes" }
  | { name: "repair"; apply: boolean; body?: Record<string, unknown>; path: string }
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

function sampleOpenings(lessonIds: string[], { apply }: Options): Command {
  if (apply !== true && lessonIds.length > 0) {
    throw usageError(
      "Lesson ids go with --apply, to write the ones the preview lists: pnpm zoonk staff write-sample-openings --apply <lessonId>...",
    );
  }

  return {
    ...post("/staff/sample-openings", { apply: apply === true, lessonIds }),
    note: sampleOpeningsNote,
  };
}

function languagePlanSizeRepair(args: string[], { apply, graph }: Options): Command {
  const [planId, ...rest] = args;
  const named = planId !== undefined || graph !== undefined;

  if (rest.length > 0 || (named && (!planId || !graph))) {
    throw usageError(
      "A plan id goes with --graph <languageSkillGraphId>, the graph to size it from: pnpm zoonk staff repair-language-plan-sizes <planId> --graph <languageSkillGraphId> [--apply]",
    );
  }

  return {
    apply: apply === true,
    ...(planId && graph && { body: { plan: { graphId: graph, id: planId } } }),
    name: "repair",
    path: "/staff/language-plan-size-repair",
  };
}

function languagePlanBandsRepair(args: string[], { apply }: Options): Command {
  const [goalId, ...rest] = args;

  if (rest.length > 0) {
    throw usageError(
      "Name at most one goal: pnpm zoonk staff repair-language-plan-bands [goalId] [--apply]",
    );
  }

  return {
    apply: apply === true,
    ...(goalId && { body: { goalId } }),
    name: "repair",
    path: "/staff/language-plan-bands-repair",
  };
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
    "staff repair-exam-reading",
    {
      arguments: 1,
      build: ([examBlueprintId], { apply }) =>
        post("/staff/exam-reading-repair", { apply: apply === true, examBlueprintId }),
      options: ["apply"],
    },
  ],
  [
    "staff repair-language-plan-bands",
    { arguments: "any", build: languagePlanBandsRepair, options: ["apply"] },
  ],
  [
    "staff repair-language-plan-sizes",
    { arguments: "any", build: languagePlanSizeRepair, options: ["apply", "graph"] },
  ],
  ["staff write-sample-openings", { arguments: "any", build: sampleOpenings, options: ["apply"] }],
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

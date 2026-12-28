import { type CommandSpec } from "./args.ts";
import { usageError } from "./errors.ts";
import { commandUsage } from "./help.ts";
import { parseWholeNumber } from "./query-options.ts";

const PATH = "/staff/drawn-lessons";

export const DRAWING_COMMANDS: readonly (readonly [string, CommandSpec])[] = [
  [
    "staff drawings next",
    {
      arguments: 0,
      build: (_args, { limit }) => {
        const listed = parseWholeNumber("limit", limit);
        const path = listed === undefined ? PATH : `${PATH}?limit=${listed}`;
        return { name: "request", request: { method: "GET", path } };
      },
      options: ["limit"],
    },
  ],
  [
    "staff drawings get",
    {
      arguments: 1,
      build: ([lessonId = ""], { out }) => {
        if (!out) {
          throw usageError(
            `"staff drawings get" needs --out <dir> for the lesson's files: ${commandUsage("staff drawings get")}`,
          );
        }

        return { action: "get", lessonId, name: "drawings", out };
      },
      options: ["out"],
    },
  ],
  [
    "staff drawings check",
    {
      arguments: 1,
      build: ([folder = ""]) => ({ action: "check", folder, name: "drawings" }),
      options: [],
    },
  ],
  [
    "staff drawings propose",
    {
      arguments: "at least one",
      build: (folders) => ({ action: "propose", folders, name: "drawings" }),
      options: [],
    },
  ],
  [
    "staff drawings good",
    {
      arguments: 1,
      build: ([lessonId = ""]) => ({
        name: "request",
        request: { body: {}, method: "POST", path: `${PATH}/${encodeURIComponent(lessonId)}/good` },
      }),
      options: [],
    },
  ],
];

import { type CommandSpec } from "./args.ts";

export const LAW_LESSON_COMMANDS: readonly (readonly [string, CommandSpec])[] = [
  [
    "staff law-lessons",
    { arguments: 0, build: () => ({ action: "list", name: "lawLessons" }), options: [] },
  ],
  [
    "staff law-lessons check",
    {
      arguments: 1,
      build: ([path = ""]) => ({ action: "check", name: "lawLessons", path }),
      options: [],
    },
  ],
  [
    "staff law-lessons send",
    {
      arguments: 1,
      build: ([path = ""], { again }) => ({
        action: "send",
        again: again === true,
        name: "lawLessons",
        path,
      }),
      options: ["again"],
    },
  ],
];

import { type CommandSpec } from "./args.ts";
import { lessonActivitiesCommand } from "./lesson-activities.ts";

export const LESSON_ACTIVITY_COMMANDS: readonly (readonly [string, CommandSpec])[] = [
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
];

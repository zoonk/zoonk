import { type Command } from "./args.ts";
import { usageError } from "./errors.ts";
import { sampleOpeningsNote } from "./notes.ts";

/** Previews the lessons to try left to write, or writes the ones named with `--apply`. */
export function sampleOpeningsCommand(
  lessonIds: string[],
  { apply }: { apply?: boolean },
): Command {
  if (apply !== true && lessonIds.length > 0) {
    throw usageError(
      "Lesson ids go with --apply, to write the ones the preview lists: pnpm zoonk staff write-sample-openings --apply <lessonId>...",
    );
  }

  return {
    name: "request",
    note: sampleOpeningsNote,
    request: {
      body: { apply: apply === true, lessonIds },
      method: "POST",
      path: "/staff/sample-openings",
    },
  };
}

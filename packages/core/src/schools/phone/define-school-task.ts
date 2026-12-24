import { type z } from "zod";
import { type SchoolAnswer } from "../access/school-answer";
import { type Upload } from "../work/keep-file";

/** `tooMany`: a day's tries are used up, which the runner of one capability never counts. */
export type TaskAnswer<Data> = SchoolAnswer<Data> | { status: "tooMany" };

export type SentFile = Upload & { type: string };

/**
 * What comes beside the input: the files, the device's own key for a change it may send twice, and the message's link
 * when that's who is asking.
 */
export type TaskSent = { files: readonly SentFile[]; key?: string; link?: string };

/** Statuses every operation can answer. Anything else a function says is a reason of its own. */
const SHARED = ["held", "notFound", "secondStepNeeded", "signedOut", "tooMany"] as const;

/** What a function of the schools' says in its own words, in the ones every operation answers with. */
export function toTaskAnswer<Data = never>(
  answer:
    | { data: Data; status: "ready" }
    | { message?: string; name?: string; reason?: string; status: string },
): TaskAnswer<Data> {
  if ("data" in answer) {
    return answer;
  }

  const { message, name, reason, status } = answer;

  if (status === "invalid") {
    return { message: message ?? "It isn't what this takes.", status };
  }

  const said = reason ?? status;
  const shared = SHARED.find((one) => one === said);
  return shared ? { status: shared } : { reason: said, status: "refused", ...(name && { name }) };
}

type TaskSpec<Input extends z.ZodObject, Output extends z.ZodType> = {
  /** Nobody is signed in yet, or somebody who is being asked who they are. */
  beforeSignIn?: true;
  /** `one` is always there. `many` are named by what they're for, and there may be none. */
  files?: "many" | "one";
  input: Input;
  /** A phone keeps it until there's a signal, so it always has a key. */
  isLate?: true;
  name: string;
  output: Output;
  run: (input: z.output<Input>, sent: TaskSent) => Promise<TaskAnswer<z.input<Output>>>;
};

export type SchoolTask = {
  beforeSignIn: boolean;
  files: "many" | "one" | null;
  input: z.ZodObject;
  isLate: boolean;
  kind: "task";
  name: string;
  output: z.ZodType;
  /** Takes what was sent as it came: what doesn't fit `input` is `invalid`. */
  run: (sent: unknown, beside: TaskSent) => Promise<TaskAnswer<unknown>>;
};

/**
 * Something a person does or opens that isn't one capability: a page made of several, a step a model helps
 * with, or getting in, when nobody is there yet. Whoever may do it is asked by the capabilities it runs, so a
 * task never reads a school's records itself. The phone apps' API runs them by name, as it does capabilities.
 */
export function defineSchoolTask<Input extends z.ZodObject, Output extends z.ZodType>({
  beforeSignIn,
  files,
  input,
  isLate,
  name,
  output,
  run,
}: TaskSpec<Input, Output>): SchoolTask {
  return {
    beforeSignIn: beforeSignIn ?? false,
    files: files ?? null,
    input,
    isLate: isLate ?? false,
    kind: "task",
    name,
    output,
    run: async (sent, beside) => {
      const parsed = input.safeParse(sent);

      if (!parsed.success) {
        return { message: parsed.error.message, status: "invalid" };
      }

      const answer = await run(parsed.data, beside);

      return answer.status === "ready"
        ? { data: output.parse(answer.data), status: "ready" }
        : answer;
    },
  };
}

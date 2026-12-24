import "server-only";
import { type ChangeCapability, type SchoolCapability } from "../access/define-school-capability";
import { readSchoolReader } from "../access/reader";
import { runSchoolCapability } from "../access/run-school-capability";
import { SCHOOL_CAPABILITIES } from "../capabilities";
import { type SchoolTask, type TaskAnswer, type TaskSent } from "./define-school-task";
import { SCHOOL_TASKS } from "./school-tasks";

export type PhoneOperation = SchoolCapability | SchoolTask;

/**
 * Everything a phone app can ask for: the capabilities it has a use for, and the tasks made of several.
 * @lintignore Knip's production run doesn't see the script that writes the schools' contract from this.
 */
export const PHONE_OPERATIONS: readonly PhoneOperation[] = [
  ...SCHOOL_CAPABILITIES.filter(({ notOnPhone }) => notOnPhone === null),
  ...SCHOOL_TASKS,
];

const byName = new Map(PHONE_OPERATIONS.map((operation) => [operation.name, operation]));

export function findPhoneOperation(name: string): PhoneOperation | null {
  return byName.get(name) ?? null;
}

function isChange(operation: PhoneOperation): operation is ChangeCapability {
  return operation.kind !== "task" && operation.action === "change";
}

/** A phone may send it a day later, so it says which one it is and is refused without a key. */
export function needsKey(operation: PhoneOperation): boolean {
  return operation.kind === "task" ? operation.isLate : isChange(operation) && operation.fromQueue;
}

/** Runs one for whoever the request says is asking, with the same answers as on the web. */
export async function runPhoneOperation({
  files,
  key,
  operation,
  sent,
}: TaskSent & { operation: PhoneOperation; sent: unknown }): Promise<TaskAnswer<unknown>> {
  if (operation.kind !== "task") {
    return runSchoolCapability({ capability: operation, key, sent });
  }

  // A page made of several says "nothing" for one that didn't answer, and an app has to hear that the session ended.
  return operation.beforeSignIn || (await readSchoolReader())
    ? operation.run(sent, { files, key })
    : { status: "signedOut" };
}

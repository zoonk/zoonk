import "server-only";
import { type LinkAnswer } from "../access/run-by-link";
import { hearMyAnswer, sendAnswerFile } from "../messages/message-tasks";
import { opensByMessageLink, runByMessageLink } from "../messages/run-by-message-link";
import { readDeliveryLink } from "../sessions/delivery-link";
import { type SchoolTask, type TaskAnswer, type TaskSent } from "./define-school-task";

/**
 * What takes a file and a message's link opens too: a voice or a paper sent back. Apart from the web's own list, since
 * these load what listens and reads pictures, which a message's page never waits for.
 */
const FILE_TASKS: readonly SchoolTask[] = [hearMyAnswer, sendAnswerFile];

const byName = new Map(FILE_TASKS.map((task) => [task.name, task]));

/** Everything else in a phone's list is closed to a request with a message's link. */
export function opensByPhoneLink(name: string): boolean {
  return opensByMessageLink(name) || byName.has(name);
}

export async function runPhoneLink({
  files,
  key,
  link,
  name,
  sent,
}: Omit<TaskSent, "link"> & { link: string; name: string; sent: Record<string, unknown> }): Promise<
  LinkAnswer<unknown> | TaskAnswer<unknown>
> {
  const task = byName.get(name);

  if (!task) {
    return runByMessageLink({ key, link, name, sent });
  }

  const opened = readDeliveryLink(link, new Date());

  return opened
    ? task.run({ ...sent, deliveryId: opened.deliveryId }, { files, key, link })
    : { status: "notFound" };
}

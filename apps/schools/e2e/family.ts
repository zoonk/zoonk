import { type FamilyMessage } from "../../../packages/core/scripts/write-family-message";
import { runInCore } from "./run-in-core";

type Copy = { deliveryId: string; link: string; personId: string };

/** A message to a child's family, with the link each adult's phone got. */
export async function writeFamilyMessage(message: FamilyMessage): Promise<Copy[]> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The script's own answer.
  return JSON.parse(await runInCore("write-family-message.ts", message)) as Copy[];
}

/** Where a link opens, with what's secret after the `#`, which no server's log keeps. */
export function toLinkPath({ link }: Pick<Copy, "link">, language?: string): string {
  return `${language ? `/${language}` : ""}/m#${link}`;
}

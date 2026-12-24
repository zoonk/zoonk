import { createHmac } from "node:crypto";
import { prisma } from "@zoonk/db";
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

/** What's stored of a code, by the key every machine of ours has. */
function digestSecret(secret: string): string {
  return createHmac("sha256", Buffer.alloc(32, "zoonk-schools-local")).update(secret).digest("hex");
}

/** Makes `code` the one just sent to somebody who typed this email, which only their mailbox reads. */
export async function setTypedCode({ code, email }: { code: string; email: string }) {
  const { id, identifier } = await prisma.verification.findFirstOrThrow({
    where: {
      identifier: { endsWith: `:${digestSecret(`family-door:${email}`)}` },
      value: { contains: ":" },
    },
  });

  await prisma.verification.update({
    data: { value: `0:${digestSecret(`${identifier}:${code}`)}` },
    where: { id },
  });
}

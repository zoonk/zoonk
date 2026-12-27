import { createHmac, hkdfSync } from "node:crypto";
import { getAuthSecret } from "@zoonk/auth/auth-secret";
import { db, eq, foundRow, tables } from "@zoonk/db";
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

const KEY_BYTES = 32;

/** As core's `seal.ts` makes its key, from the login secret the tests' servers share. */
const recordsKey = Buffer.from(
  hkdfSync("sha256", getAuthSecret() ?? "", "", "zoonk-schools-records", KEY_BYTES),
);

const digestSecret = (secret: string) =>
  createHmac("sha256", recordsKey).update(secret).digest("hex");

/** Makes `code` the one just sent to somebody who typed this email, which only their mailbox reads. */
export async function setTypedCode({ code, email }: { code: string; email: string }) {
  const { id, identifier } = foundRow(
    await db.query.verifications.findFirst({
      where: {
        identifier: { like: `%:${digestSecret(`family-door:${email}`)}` },
        value: { like: "%:%" },
      },
    }),
  );

  await db
    .update(tables.verifications)
    .set({ value: `0:${digestSecret(`${identifier}:${code}`)}` })
    .where(eq(tables.verifications.id, id));
}

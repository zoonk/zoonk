import "server-only";
import { type SchoolKey, type SchoolKeyKind, db } from "@zoonk/db";
import { digestCode, readKeyLink } from "./derive-key";
import { CODE_LENGTH, INVITATION_LENGTH, readTypedCode } from "./key-code";

/** The key a typed code opens, live or not, in whichever school it is. */
export function findKeyByCode({
  code,
  kind,
}: {
  code: string;
  kind: "classCode" | "invitation";
}): Promise<SchoolKey | null> {
  const typed = readTypedCode(code, kind === "invitation" ? INVITATION_LENGTH : CODE_LENGTH);

  return db.query.schoolKeys
    .findFirst({ where: { digest: digestCode({ code: typed, kind }) } })
    .then((row) => row ?? null);
}

/** The same for what a square or an email's link holds. Null for one nobody signed. */
export async function findKeyByLink({
  kind,
  link,
}: {
  kind: SchoolKeyKind;
  link: string;
}): Promise<SchoolKey | null> {
  const id = readKeyLink({ kind, link });
  const key = id && (await db.query.schoolKeys.findFirst({ where: { id, kind } }));
  return key || null;
}

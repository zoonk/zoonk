import "server-only";
import { type SchoolKey, type SchoolKeyKind, prisma } from "@zoonk/db";
import { digestCode, readKeyLink } from "./derive-key";
import { readTypedCode } from "./key-code";

/** The key a typed code opens, live or not, in whichever school it is. */
export function findKeyByCode({
  code,
  kind,
}: {
  code: string;
  kind: "classCode" | "invitation";
}): Promise<SchoolKey | null> {
  return prisma.schoolKey.findUnique({
    where: { digest: digestCode({ code: readTypedCode(code), kind }) },
  });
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
  return id ? prisma.schoolKey.findUnique({ where: { id, kind } }) : null;
}

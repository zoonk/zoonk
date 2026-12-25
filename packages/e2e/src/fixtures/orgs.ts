import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";

/** Playwright runs outside the Next.js server, so this can't use the auth-bound fixtures. */
export async function getAiOrganization() {
  await db
    .insert(tables.organizations)
    .values({ id: randomUUID(), kind: "brand", name: "Zoonk AI", slug: AI_ORG_SLUG })
    .onConflictDoNothing({ target: tables.organizations.slug });

  return foundRow(await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }));
}

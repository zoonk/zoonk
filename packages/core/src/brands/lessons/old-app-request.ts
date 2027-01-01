import "server-only";
import { db, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { getLearnerSession } from "../../users/get-session";
import { type BrandProfile } from "../directory/contract";
import { getBrandProfile } from "../directory/get-brand-profile";

const sentSchema = z.object({ brandSlug: z.string(), language: z.string(), words: z.string() });

type Sent = z.infer<typeof sentSchema>;

type OldRequest = Sent & { brand: BrandProfile; id: string };

type Answer = { request: OldRequest; status: "ready" } | { status: "notFound" | "unauthorized" };

const toKey = (userId: string) => `old-brand-request:${userId}`;

/**
 * What someone wrote on a company's page in an app from before its lessons. That app calls it their
 * own plan and reads it back to offer learning it on Zoonk, so it's theirs alone for a day and the
 * company never gets it: only `askCompany` sends it something.
 */
export async function keepOldRequest(sent: Sent): Promise<Answer> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const brand = await getBrandProfile(sent);

  if (!brand) {
    return { status: "notFound" };
  }

  const { id } = await db
    .insert(tables.verifications)
    .values({
      expiresAt: new Date(Date.now() + MS_PER_DAY),
      identifier: toKey(session.user.id),
      value: JSON.stringify(sent),
    })
    .returning({ id: tables.verifications.id })
    .then(foundRow);

  return { request: { ...sent, brand, id }, status: "ready" };
}

export async function getOldRequest(id: string): Promise<Answer> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const kept = isUuid(id)
    ? await db.query.verifications.findFirst({
        where: { expiresAt: { gt: new Date() }, id, identifier: toKey(session.user.id) },
      })
    : null;

  const sent = kept && sentSchema.parse(JSON.parse(kept.value));
  const brand = sent && (await getBrandProfile(sent));

  return sent && brand
    ? { request: { ...sent, brand, id }, status: "ready" }
    : { status: "notFound" };
}

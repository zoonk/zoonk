import "server-only";
import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type BrandActor, type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { toAttachment } from "./_utils/store-attachment";
import { type Attachment } from "./contract";

const KEPT_DAYS = 7;

const askSchema = z.object({
  organizationId: uuidSchema(),
  pictures: z.array(z.object({ id: uuidSchema(), shows: z.string() })),
});

type Asked = z.infer<typeof askSchema>["pictures"][number];

type PictureAsk = { pictures: (Asked & { attachment: Attachment | null })[] };

const toIdentifier = (askId: string) => `brand-pictures:${askId}`;

/**
 * Asks the company's team for pictures their AI can't take or send itself: a page of their own, with
 * what each has to show. Each has its id already, so the AI can write with it before it's there.
 */
export async function askForPictures(
  { organizationId, slug }: Pick<BrandActor, "organizationId" | "slug">,
  shows: readonly string[],
): Promise<{ addAt: string; expiresAt: Date; pictures: Asked[] }> {
  const askId = randomUUID();
  const expiresAt = new Date(Date.now() + KEPT_DAYS * MS_PER_DAY);
  const pictures = shows.map((one) => ({ id: randomUUID(), shows: one }));

  await db
    .insert(tables.verifications)
    .values({
      expiresAt,
      identifier: toIdentifier(askId),
      value: JSON.stringify({ organizationId, pictures }),
    });

  return {
    addAt: siteUrl({ path: `${DASHBOARD_PATHS.pictures}/${askId}`, slug }),
    expiresAt,
    pictures,
  };
}

/** What an ask still waits for, for anyone on the team. */
export async function getPictureAsk({
  askId,
  organizationId: asked,
}: {
  askId: string;
  organizationId?: string;
}): Promise<BrandRefusal | (PictureAsk & { status: "ready" })> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;

  const row = isUuid(askId)
    ? await db.query.verifications.findFirst({
        where: { expiresAt: { gt: new Date() }, identifier: toIdentifier(askId) },
      })
    : null;

  const { data: ask } = askSchema.safeParse(row && JSON.parse(row.value));

  if (ask?.organizationId !== organizationId) {
    return { status: "notFound" };
  }

  const added = await db.query.brandAttachments.findMany({
    where: { id: { in: ask.pictures.map(({ id }) => id) }, organizationId },
  });

  return {
    pictures: ask.pictures.map((picture) => {
      const sent = added.find(({ id }) => id === picture.id);
      return { ...picture, attachment: sent ? toAttachment(sent) : null };
    }),
    status: "ready",
  };
}

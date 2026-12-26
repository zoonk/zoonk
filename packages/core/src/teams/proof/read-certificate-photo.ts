import "server-only";
import { randomUUID } from "node:crypto";
import { readCertificatePhoto } from "@zoonk/ai/tasks/teams/read-certificate-photo";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { settleHold } from "../../brands/billing/charges";
import { renderPdfPage } from "../../library/sources/render-pdf-page";
import { defineOwnChange } from "../access/define-teams-capability";
import { runOwnCapability } from "../access/run-own-capability";
import { type TeamsAnswer, notThere, refuse } from "../access/teams-answer";
import { holdForCompany } from "../money/hold-for-company";
import { getLastDayReached } from "../required/_utils/today";
import { type CertificateReading, toCertificateReading } from "./certificate-reading";
import { openProofFile, toOwnProofFile } from "./proof-files";

const PDF = "application/pdf";

/**
 * Set aside before a photo of theirs is opened, so many asked for at once stop at the company's limit. The
 * hold's id is ours, never the page's: the same photo sent again is another reading.
 */
const startReadingPhoto = defineOwnChange({
  input: z.strictObject({ url: z.string() }),
  name: "startReadingPhoto",
  output: z.object({
    country: z.string(),
    file: z.string(),
    holdId: uuidSchema(),
    name: z.string(),
    today: z.iso.date(),
    userId: uuidSchema(),
  }),
  run: async ({ actor, db, now, tx }, { url }) => {
    const file = toOwnProofFile(actor, url);

    const [company, person] = await Promise.all([
      db.query.teamsCompanies.findFirst(),
      db.query.teamsPeople.findFirst(),
    ]);

    if (!file || !company || !person) {
      return notThere();
    }

    const { name, organizationId, userId } = actor;

    const held = await holdForCompany(tx, {
      id: randomUUID(),
      now,
      organizationId,
      userId,
      what: "help",
    });

    return held.status === "held"
      ? {
          country: company.country,
          file,
          holdId: held.holdId,
          name,
          today: toIsoDay(getLastDayReached({ company, now, person })),
          userId,
        }
      : refuse(held.status);
  },
});

async function openPhoto(url: string): Promise<{ image: Uint8Array; mediaType: string } | null> {
  const file = await openProofFile(url);

  if (!file) {
    return null;
  }

  const bytes = new Uint8Array(await new Response(file.stream).arrayBuffer());

  if (file.contentType !== PDF) {
    return { image: bytes, mediaType: file.contentType };
  }

  const page = await renderPdfPage({ bytes, index: 0 });
  return page && { image: Buffer.from(page.data, "base64"), mediaType: page.mediaType };
}

/**
 * They fix what it read beside the photo, and somebody at the company looks at both before it counts. A
 * refusal or a failure only means they type it: a company with help turned off, or with no plan, loses
 * nothing else.
 *
 * It answers somebody who's waiting, so an action calls it, never a page.
 */
export async function readMyCertificatePhoto({
  company,
  url,
}: {
  company: string;
  url: string;
}): Promise<TeamsAnswer<CertificateReading>> {
  const started = await runOwnCapability({ capability: startReadingPhoto, company, sent: { url } });

  if (started.status !== "ready") {
    return started;
  }

  const { file, holdId, userId, ...whose } = startReadingPhoto.output.parse(started.data);

  const { data: reading, error } = await safeAsync(async () => {
    const photo = await openPhoto(file);

    if (!photo) {
      return null;
    }

    const { data } = await readCertificatePhoto({
      ...photo,
      analytics: { contentScope: "personal", distinctId: userId, holdId },
    });

    return toCertificateReading(data, whose);
  });

  // A photo that couldn't be opened made no call, and only a call ends a hold by itself.
  await settleHold(holdId);

  if (error) {
    reportFailure("A certificate's photo couldn't be read", { error: withoutPayload(error) });
  }

  return reading ? { data: reading, status: "ready" } : { reason: "notRead", status: "refused" };
}

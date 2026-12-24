import "server-only";
import { readCertificatePhoto } from "@zoonk/ai/tasks/teams/read-certificate-photo";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import { renderPdfPage } from "../../library/sources/render-pdf-page";
import { findCompanyId } from "../access/find-company";
import { systemDb } from "../access/system-db";
import { type TeamsActor, getTeamsActor } from "../access/teams-actor";
import { NOT_FOUND, type TeamsAnswer } from "../access/teams-answer";
import { getCompanyDay, toIsoDay } from "../required/_utils/today";
import { type CertificateReading, toCertificateReading } from "./certificate-reading";
import { openProofFile, toOwnProofFile } from "./proof-files";

/** A fraction of a cent each, on us. Nobody has this many certificates to send in a day. */
const MAX_A_DAY = 20;

const PDF = "application/pdf";

const NOTHING_READ: CertificateReading = {
  otherName: null,
  said: { doneOn: null, givenBy: null, title: null, validUntil: null },
  subject: "unreadable",
};

async function isOverToday({ userId }: Pick<TeamsActor, "userId">): Promise<boolean> {
  const read = await prisma.aiCall.count({
    where: {
      createdAt: { gte: getUsagePeriodStarts(new Date()).day },
      task: "read-certificate-photo",
      userId,
    },
  });

  return read >= MAX_A_DAY;
}

/** The photo itself, or a PDF's first page as one. */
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
 * Reads the photo somebody just sent of their own certificate, to fill in what they'd type. They fix it beside
 * the photo, and somebody at the company looks at both before it counts. When nothing can be read, they type.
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
  const organizationId = await findCompanyId(prisma, company);
  const actor = organizationId ? await getTeamsActor({ organizationId }) : null;

  if (!organizationId || !actor) {
    return NOT_FOUND;
  }

  if (actor.status !== "ready") {
    return actor;
  }

  const file = toOwnProofFile(actor, url);

  if (!file || (await isOverToday(actor))) {
    return file ? { data: NOTHING_READ, status: "ready" } : NOT_FOUND;
  }

  const { data: reading, error } = await safeAsync(async () => {
    const [photo, place] = await Promise.all([
      openPhoto(file),
      systemDb(prisma, organizationId).teamsCompany.findFirstOrThrow(),
    ]);

    if (!photo) {
      return NOTHING_READ;
    }

    const { data } = await readCertificatePhoto({
      ...photo,
      analytics: { contentScope: "personal", distinctId: actor.userId },
    });

    return toCertificateReading(data, {
      country: place.country,
      name: actor.name,
      today: toIsoDay(getCompanyDay(place, new Date())),
    });
  });

  if (error) {
    reportFailure("A certificate's photo couldn't be read", { error });
  }

  return { data: reading ?? NOTHING_READ, status: "ready" };
}

import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readSentLogo } from "../../brands/logo/read-sent-logo";
import { uploadImage } from "../../images/upload-image";
import { defineTeamsChange, defineTeamsRead } from "../access/define-teams-capability";
import { changeTeams, readTeams } from "../access/run-teams-capability";
import { type TeamsAnswer, notThere } from "../access/teams-answer";

type Saved = { saved: true };

/** Where a company's public files are. Its own mark is the only one: everybody it writes to sees it. */
export function getPublicFolder(organizationId: string): string {
  return `teams/${organizationId}/`;
}

/** Asked before any byte of theirs is kept. */
export const seeLogoFolder = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeLogoFolder",
  needs: "runs",
  output: z.object({ organizationId: uuidSchema() }),
  reach: "company",
  run: async ({ actor: { organizationId } }) => ({ organizationId }),
  tool: false,
});

/** Null goes back to its initials. One we didn't store for them is never shown as theirs. */
export const changeLogo = defineTeamsChange({
  input: z.strictObject({ logo: z.url().nullable() }),
  name: "changeLogo",
  needs: "runs",
  output: z.object({ saved: z.literal(true) }),
  reach: "company",
  run: async ({ actor, db }, { logo }) => {
    if (logo && !new URL(logo).pathname.startsWith(`/${getPublicFolder(actor.organizationId)}`)) {
      return notThere();
    }

    const before = await db.organization.read();
    await db.organization.change({ logo });

    return {
      after: { has: logo !== null },
      before: { has: before.logo !== null },
      output: { saved: true as const },
    };
  },
  tool: false,
});

/**
 * Puts a picture in every place the company's mark shows, or takes it off. The one before stays stored, since
 * emails that left still show it, and goes with the company.
 */
export async function sendLogo({
  company,
  image,
}: {
  company: string;
  image: Uint8Array | null;
}): Promise<TeamsAnswer<Saved>> {
  if (!image) {
    return changeTeams(changeLogo, { company, input: { logo: null } });
  }

  const asked = await readTeams(seeLogoFolder, { company, input: {} });

  if (asked.status !== "ready") {
    return asked;
  }

  const read = await readSentLogo(image);

  if (read.status !== "ready") {
    return { reason: read.status, status: "refused" };
  }

  const { data: logo, error } = await uploadImage({
    fileName: `${getPublicFolder(asked.data.organizationId)}logo.webp`,
    image: read.image,
  });

  if (error) {
    throw error;
  }

  return changeTeams(changeLogo, { company, input: { logo } });
}

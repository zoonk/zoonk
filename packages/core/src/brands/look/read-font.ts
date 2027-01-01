import "server-only";
import { get } from "@vercel/blob";
import { db } from "@zoonk/db";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { getBrandActor } from "../_utils/brand-actor";
import { listFontIds, toCompanyLook } from "./get-company-look";
import { FONT_TYPES, fontFilesSchema } from "./look-contract";

type FontPlace = { file: number; fontId: string };

function findFont(fontId: string) {
  return db.query.brandFonts.findFirst({
    columns: { files: true, organizationId: true },
    where: { id: fontId },
    with: { organization: { columns: {}, with: { brandSite: { columns: { look: true } } } } },
  });
}

async function openFile({ file, files }: { file: number; files: unknown }) {
  const found = fontFilesSchema.parse(files)[file];

  const blob =
    found && (await get(found.pathname, { access: "private", ...getPrivateBlobStore() }));

  return found && blob?.stream
    ? { contentType: FONT_TYPES[found.format], stream: blob.stream }
    : null;
}

/**
 * One file of the typeface this company's page wears now, for anyone. Null for another company's, and
 * for one its team only tries or wore before.
 */
export async function readPageFont({
  file,
  fontId,
  organizationId,
}: FontPlace & { organizationId: string }) {
  const font = await findFont(fontId);
  const look = toCompanyLook(font?.organization.brandSite?.look ?? null);

  return font?.organizationId === organizationId && look && listFontIds(look).includes(fontId)
    ? openFile({ file, files: font.files })
    : null;
}

/** One file of any typeface the company has, for its team. */
export async function readTeamFont({ file, fontId }: FontPlace) {
  const font = await findFont(fontId);

  const actor =
    font && (await getBrandActor({ organizationId: font.organizationId, role: "member" }));

  return font && actor?.status === "ready" ? openFile({ file, files: font.files }) : null;
}

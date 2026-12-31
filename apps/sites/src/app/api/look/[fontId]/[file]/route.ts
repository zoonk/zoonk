import { readPageFont } from "@zoonk/core/brands/look/read-font";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type NextRequest } from "next/server";

/** A file never changes, so a phone asks for it once. */
const KEPT = {
  "Cache-Control": "public, max-age=31536000, immutable",
  "Cross-Origin-Resource-Policy": "same-origin",
};

function missing() {
  return new Response(null, { status: 404 });
}

/** One file of the typeface the company at this address wears, and no other. */
export async function GET(_: NextRequest, { params }: RouteContext<"/api/look/[fontId]/[file]">) {
  const [site, { file, fontId }] = await Promise.all([getRequestTeamSite(), params]);

  if (!site?.claimed || !uuidSchema().safeParse(fontId).success) {
    return missing();
  }

  const font = await readPageFont({
    file: Number(file),
    fontId,
    organizationId: site.organizationId,
  });

  return font
    ? new Response(font.stream, { headers: { ...KEPT, "Content-Type": font.contentType } })
    : missing();
}

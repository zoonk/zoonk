import { keepAtEdge } from "@/lib/keep-at-edge";
import { readPageFont } from "@zoonk/core/brands/look/read-font";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { type NextRequest } from "next/server";

const YEAR_IN_SECONDS = 31_536_000;

function missing() {
  return new Response(null, { status: 404 });
}

/** One file of the typeface the company at this address wears, and no other. A file never changes. */
export async function GET(_: NextRequest, { params }: RouteContext<"/api/look/[fontId]/[file]">) {
  const [site, { file, fontId }] = await Promise.all([getRequestTeamSite(), params]);

  if (!site?.claimed || !uuidSchema().safeParse(fontId).success) {
    return missing();
  }

  const { organizationId } = site;
  const font = await readPageFont({ file: Number(file), fontId, organizationId });

  return font
    ? new Response(font.stream, {
        headers: {
          ...keepAtEdge({ organizationId, seconds: YEAR_IN_SECONDS }),
          "Cache-Control": `public, max-age=${YEAR_IN_SECONDS}, immutable`,
          "Content-Type": font.contentType,
          "Cross-Origin-Resource-Policy": "same-origin",
        },
      })
    : missing();
}

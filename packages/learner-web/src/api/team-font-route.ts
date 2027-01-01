import "server-only";
import { readTeamFont } from "@zoonk/core/brands/look/read-font";
import { uuidSchema } from "@zoonk/utils/uuid-schema";

type Params = { file: string; fontId: string };

/** A file never changes, but only its company's team may open it. */
const KEPT = "private, max-age=86400, immutable";

/** One file of a typeface the team tries or approves, on its own site and on zoonk.com. */
export async function GET(_: Request, { params }: { params: Promise<Params> }): Promise<Response> {
  const { file, fontId } = await params;

  const font = uuidSchema().safeParse(fontId).success
    ? await readTeamFont({ file: Number(file), fontId })
    : null;

  return font
    ? new Response(font.stream, {
        headers: { "Cache-Control": KEPT, "Content-Type": font.contentType },
      })
    : new Response(null, { status: 404 });
}

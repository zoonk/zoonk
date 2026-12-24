import { toOwnFileResponse } from "@zoonk/core/files/read-own-file";
import { readWorkFile } from "@zoonk/core/schools/work/store-work-file";
import { httpStatus } from "@zoonk/utils/http-status";
import { isUuid } from "@zoonk/utils/uuid";

type Context = RouteContext<"/api/work-files/[workId]/[name]">;

const SHOWN = /^(?:audio|image)\/|^application\/pdf$/u;

/** One file somebody handed in. Every opening asks who may see it now, and nobody else may keep a copy. */
export async function GET(request: Request, { params }: Context) {
  const { name, workId } = await params;

  if (!isUuid(workId)) {
    return new Response(null, { status: httpStatus.notFound });
  }

  const file = await readWorkFile({
    ifNoneMatch: request.headers.get("if-none-match"),
    name,
    workId,
  });

  if (file.status === "notFound" || file.status === "unauthorized") {
    return new Response(null, { status: httpStatus.notFound });
  }

  const response = await toOwnFileResponse({ file, range: request.headers.get("range") });

  // Anything a browser doesn't simply show is saved instead.
  if (file.status === "ready" && !SHOWN.test(file.contentType)) {
    response.headers.set("content-disposition", `attachment; filename="${name}"`);
  }

  return response;
}

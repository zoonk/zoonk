import { toOwnFileResponse } from "@zoonk/core/files/read-own-file";
import { readAnswerFile } from "@zoonk/core/schools/messages/answer-files";
import { httpStatus } from "@zoonk/utils/http-status";
import { isUuid } from "@zoonk/utils/uuid";

type Context = RouteContext<"/api/message-files/[deliveryId]/[which]">;

/** Ours are drawn again as WebP, so no other picture is one we stored. */
const SHOWN = /^(?:audio\/[\w.+-]+|image\/webp|application\/pdf)$/u;

/** What a family sent back, for whoever it went to. Every opening asks who may see it now. */
export async function GET(request: Request, { params }: Context) {
  const { deliveryId, which } = await params;
  const ifNoneMatch = request.headers.get("if-none-match");

  const file = isUuid(deliveryId)
    ? await readAnswerFile({ deliveryId, ifNoneMatch, which })
    : ({ status: "notFound" } as const);

  if (file.status === "notFound" || file.status === "unauthorized") {
    return new Response(null, { status: httpStatus.notFound });
  }

  const response = await toOwnFileResponse({ file, range: request.headers.get("range") });

  // Anything a browser doesn't simply show is saved instead.
  if (file.status === "ready" && !SHOWN.test(file.contentType)) {
    response.headers.set("content-disposition", "attachment");
  }

  return response;
}

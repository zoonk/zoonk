import { toPrivateFileResponse } from "@zoonk/core/files/private-file";
import { readDocumentFile } from "@zoonk/core/teams/documents/see-document-page";
import { httpStatus } from "@zoonk/utils/http-status";

/** What a browser draws by itself. Anything else is saved, so a file nobody here made never runs on this address. */
function isDrawn(contentType: string): boolean {
  return contentType === "application/pdf" || /^image\/(?:jpeg|png|webp)$/u.test(contentType);
}

/** A document as somebody sent it, for whoever writes the company's courses. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/documents/[company]/[document]">,
) {
  const { company, document: documentId } = await params;

  const { file, title } = await readDocumentFile({
    company,
    documentId,
    ifNoneMatch: request.headers.get("if-none-match"),
  });

  if (file.status === "notFound") {
    return new Response(null, { status: httpStatus.notFound });
  }

  const response = await toPrivateFileResponse({ file, range: request.headers.get("range") });

  if (file.status === "ready") {
    const how = isDrawn(file.contentType) ? "inline" : "attachment";

    response.headers.set(
      "Content-Disposition",
      `${how}; filename*=UTF-8''${encodeURIComponent(title)}`,
    );
  }

  return response;
}

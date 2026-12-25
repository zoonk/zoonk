import { toPrivateFileResponse } from "@zoonk/core/files/private-file-response";
import { readLessonFile } from "@zoonk/core/teams/lessons/see-lesson-file";
import { httpStatus } from "@zoonk/utils/http-status";

/** A picture of a lesson, on this address because an image request carries only this address's session. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/files/[folder]/[ownerId]/[name]">,
) {
  const { folder, name, ownerId } = await params;

  const file = await readLessonFile({
    ifNoneMatch: request.headers.get("if-none-match"),
    pathname: `${folder}/${ownerId}/${name}`,
  });

  return file.status === "notFound"
    ? new Response(null, { status: httpStatus.notFound })
    : toPrivateFileResponse({ file, range: request.headers.get("range") });
}

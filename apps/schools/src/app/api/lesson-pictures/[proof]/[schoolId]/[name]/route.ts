import { toPrivateFileResponse } from "@zoonk/core/files/private-file-response";
import { readLessonPicture } from "@zoonk/core/schools/library/lesson-pictures";
import { httpStatus } from "@zoonk/utils/http-status";

type Context = RouteContext<"/api/lesson-pictures/[proof]/[schoolId]/[name]">;

/** A picture of a school's own lesson. Its address is signed, and only a page showing the lesson has it. */
export async function GET(request: Request, { params }: Context) {
  const { name, proof, schoolId } = await params;

  const file = await readLessonPicture({
    ifNoneMatch: request.headers.get("if-none-match"),
    name: decodeURIComponent(name),
    proof,
    schoolId,
  });

  return file.status === "notFound" || file.status === "unauthorized"
    ? new Response(null, { status: httpStatus.notFound })
    : toPrivateFileResponse({ file, range: request.headers.get("range") });
}

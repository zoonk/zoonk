import { openWorkFile } from "@zoonk/core/schools/work/open-work-file";
import { httpStatus } from "@zoonk/utils/http-status";

export async function GET(
  { headers }: Request,
  { params }: RouteContext<"/api/work-files/[workId]/[name]">,
) {
  const file = await openWorkFile({ ...(await params), headers });
  return file ?? new Response(null, { status: httpStatus.notFound });
}

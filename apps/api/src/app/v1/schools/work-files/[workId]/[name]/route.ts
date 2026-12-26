import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { openWorkFile } from "@zoonk/core/schools/work/open-work-file";

async function getWorkFile(
  { headers }: Request,
  { params }: RouteContext<"/v1/schools/work-files/[workId]/[name]">,
) {
  return (await openWorkFile({ ...(await params), headers })) ?? errors.notFound();
}

export const GET = withApiErrorBoundary("/v1/schools/work-files/[workId]/[name]", getWorkFile);

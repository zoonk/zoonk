import { openAnswerFile } from "@zoonk/core/schools/messages/open-answer-file";
import { httpStatus } from "@zoonk/utils/http-status";

export async function GET(
  { headers }: Request,
  { params }: RouteContext<"/api/message-files/[deliveryId]/[which]">,
) {
  const file = await openAnswerFile({ ...(await params), headers });
  return file ?? new Response(null, { status: httpStatus.notFound });
}

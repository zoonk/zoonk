import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { openAnswerFile } from "@zoonk/core/schools/messages/open-answer-file";

async function getMessageFile(
  { headers }: Request,
  { params }: RouteContext<"/v1/schools/message-files/[deliveryId]/[which]">,
) {
  return (await openAnswerFile({ ...(await params), headers })) ?? errors.notFound();
}

export const GET = withApiErrorBoundary(
  "/v1/schools/message-files/[deliveryId]/[which]",
  getMessageFile,
);

import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { openBoardPhoto } from "@zoonk/core/schools/day/store-board-photo";

async function getBoardPhoto(
  { headers }: Request,
  { params }: RouteContext<"/v1/schools/board-photos/[sessionId]/[name]">,
) {
  return (await openBoardPhoto({ ...(await params), headers })) ?? errors.notFound();
}

export const GET = withApiErrorBoundary(
  "/v1/schools/board-photos/[sessionId]/[name]",
  getBoardPhoto,
);

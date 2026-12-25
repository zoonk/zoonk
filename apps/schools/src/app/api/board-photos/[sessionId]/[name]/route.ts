import { openBoardPhoto } from "@zoonk/core/schools/day/store-board-photo";
import { httpStatus } from "@zoonk/utils/http-status";

export async function GET(
  { headers }: Request,
  { params }: RouteContext<"/api/board-photos/[sessionId]/[name]">,
) {
  const file = await openBoardPhoto({ ...(await params), headers });
  return file ?? new Response(null, { status: httpStatus.notFound });
}

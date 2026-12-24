import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { readQueryParams } from "@/lib/request-input";
import { toAppLesson } from "@/lib/schools/app-answers";
import { boardQuerySchema } from "@/lib/schools/file-requests";
import { followBoard } from "@zoonk/core/schools/room/follow-board";

const NO_STORE = { "Cache-Control": "no-store" };

/** Asked once a second, so nothing is sent again while the board shows the same. */
async function getBoard(request: Request, { params }: RouteContext<"/v1/schools/boards/[code]">) {
  const { turn } = readQueryParams(request, boardQuerySchema);
  const { code } = await params;
  const followed = await followBoard(code);

  if (!followed) {
    return errors.notFound();
  }

  const { board, className } = followed;

  if (turn === String(board?.turn ?? 0)) {
    return new Response(null, { headers: NO_STORE, status: 204 });
  }

  const shown = board && { ...board, screen: board.screen && (await toAppLesson(board.screen)) };

  return Response.json({ data: { board: shown, className } }, { headers: NO_STORE });
}

export const GET = withApiErrorBoundary("/v1/schools/boards/[code]", getBoard);

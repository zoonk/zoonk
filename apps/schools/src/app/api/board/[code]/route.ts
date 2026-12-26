import { followBoard } from "@zoonk/core/schools/room/follow-board";
import { httpStatus } from "@zoonk/utils/http-status";
import { type NextRequest } from "next/server";

const NO_STORE = { "Cache-Control": "no-store" };

/** What a class's board shows now, asked once a second. Nothing is sent again while it's the same. */
export async function GET(
  { nextUrl: { searchParams } }: NextRequest,
  { params }: RouteContext<"/api/board/[code]">,
) {
  const { code } = await params;
  const followed = await followBoard(code);

  if (!followed) {
    return new Response(null, { headers: NO_STORE, status: httpStatus.notFound });
  }

  const turn = String(followed.board?.turn ?? 0);

  return searchParams.get("turn") === turn
    ? new Response(null, { headers: NO_STORE, status: httpStatus.noContent })
    : Response.json(followed, { headers: NO_STORE });
}

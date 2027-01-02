import { toFaceSvg } from "@/components/look/face/face-image";
import { PICKED_FACES } from "@/components/look/face/picked-faces";
import { DRAWN_FACES, toDrawnFace } from "@zoonk/core/teams/people/person-look-contract";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { httpStatus } from "@zoonk/utils/http-status";

const DAY = 86_400;
const WEEK = DAY * DAYS_PER_WEEK;

export function generateStaticParams() {
  return DRAWN_FACES.map((face) => ({ face }));
}

/** A face somebody picked for themselves, the same file for everybody. */
export async function GET(_request: Request, { params }: RouteContext<"/api/faces/[face]">) {
  const { face: asked } = await params;
  const face = toDrawnFace(asked);

  if (!face) {
    return new Response(null, { status: httpStatus.notFound });
  }

  return new Response(toFaceSvg({ look: PICKED_FACES[face], mood: "warm" }), {
    headers: {
      "Cache-Control": `public, max-age=${DAY}, stale-while-revalidate=${WEEK}`,
      "Content-Type": "image/svg+xml",
    },
  });
}

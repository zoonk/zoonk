import { getKeptDay } from "@zoonk/core/schools/day/get-kept-day";

/** What a teacher's phone keeps for a room with no signal. Null for anyone else. */
export async function GET() {
  return Response.json(await getKeptDay(), { headers: { "Cache-Control": "private, no-store" } });
}

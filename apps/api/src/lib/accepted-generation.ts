import { httpStatus } from "@/lib/api-errors";
import { NextResponse } from "next/server";

/** The client follows the run at `Location`, then sends its request again. */
export function acceptedGeneration(generationId: string | null, status = "generating") {
  return NextResponse.json(
    { generationId, status },
    {
      headers: generationId
        ? { Location: `/v1/generations/${encodeURIComponent(generationId)}` }
        : undefined,
      status: httpStatus.accepted,
    },
  );
}

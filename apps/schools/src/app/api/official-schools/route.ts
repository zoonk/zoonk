import { findOfficialSchools } from "@zoonk/core/schools/official-schools/find-official-schools";
import { type NextRequest, NextResponse } from "next/server";

/** Public facts from official lists, asked at each pause in typing. */
export async function GET(request: NextRequest) {
  const schools = await findOfficialSchools(request.nextUrl.searchParams.get("q") ?? "");
  return NextResponse.json({ schools }, { headers: { "Cache-Control": "public, max-age=3600" } });
}

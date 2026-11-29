import { codeLanguageCatalog } from "@zoonk/core/library/activities/programs/program-languages";
import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json(codeLanguageCatalog(), {
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" },
  });
}

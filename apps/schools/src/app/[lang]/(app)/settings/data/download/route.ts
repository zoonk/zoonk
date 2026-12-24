import { listRecordFiles, toFileName } from "@/lib/records/list-record-files";
import { takeRecords } from "@zoonk/core/schools/data/take-records";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { makeZip } from "client-zip";
import { type NextRequest } from "next/server";

/** A large school's files take minutes to send. */
export const maxDuration = 800;

/** Which records: a whole school's, or one child's for the family that asked. */
function readWhose(searchParams: URLSearchParams) {
  const personId = searchParams.get("person");
  const schoolId = searchParams.get("school");

  if (isUuid(personId)) {
    return { personId };
  }

  return isUuid(schoolId) ? { schoolId } : null;
}

/** Made while it downloads and kept nowhere, so no copy of a school's records is left behind. */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[lang]/settings/data/download">,
) {
  const { lang } = await params;
  const locale = getSupportedLocaleFromLanguage(lang);
  const whose = readWhose(request.nextUrl.searchParams);
  const answer = whose && (await takeRecords({ language: locale, whose }));

  if (answer?.status !== "ready") {
    return new Response(null, { status: 404 });
  }

  const today = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
  const { name } = answer.data;

  const files = listRecordFiles({
    isChild: whose !== null && "personId" in whose,
    locale,
    records: answer.data,
    today,
  });

  return new Response(makeZip(files), {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${toFileName(name)} ${today}.zip`)}`,
      "Content-Type": "application/zip",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import { readProofPages } from "@/lib/company-files";
import { fileResponse } from "@/lib/file-response";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

/** Every proof there is, one page for each person, in a file that opens in any browser and needs nothing of ours. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/[lang]/c/[company]/settings/data/proof">,
) {
  const { company, lang } = await params;
  const parts = await readProofPages(company, getSupportedLocaleFromLanguage(lang));

  return parts
    ? fileResponse(parts, { name: `${company}-proof.html`, type: "text/html" })
    : new Response(null, { status: 404 });
}

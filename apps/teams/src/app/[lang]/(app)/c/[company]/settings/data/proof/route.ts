import { readProofPages } from "@/lib/company-files";
import { fileResponse } from "@/lib/file-response";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

/** The file opens in any browser and needs nothing of ours. `person` is one person's alone. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/[lang]/c/[company]/settings/data/proof">,
) {
  const { company, lang } = await params;
  const personId = new URL(request.url).searchParams.get("person") ?? undefined;
  const locale = getSupportedLocaleFromLanguage(lang);
  const parts = await readProofPages({ company, locale, personId });

  return parts
    ? fileResponse(parts, { name: `${company}-proof.html`, type: "text/html" })
    : new Response(null, { status: 404 });
}

import { COMPANY_FILES, isCompanyFile } from "@/lib/company-files";
import { fileResponse } from "@/lib/file-response";

/** One of the files a company can take any day. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/data/[company]/[file]">,
) {
  const { company, file } = await params;
  const written = isCompanyFile(file) ? await COMPANY_FILES[file](company) : null;

  return written
    ? fileResponse(written.parts, { name: `${company}-${written.name}`, type: written.type })
    : new Response(null, { status: 404 });
}

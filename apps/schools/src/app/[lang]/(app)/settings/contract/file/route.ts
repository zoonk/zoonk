import { toContractFileResponse } from "@zoonk/core/contracts/contract-file";
import { getSchoolContractFile } from "@zoonk/core/schools/plans/get-contract";
import { isUuid } from "@zoonk/utils/uuid";

/** The signed contract or one of its invoices. The school is named, since another may be open elsewhere. */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("of");
  const schoolId = searchParams.get("school");

  const file =
    isUuid(id) && isUuid(schoolId) ? await getSchoolContractFile({ id, schoolId }) : null;

  return file ? toContractFileResponse(file) : new Response(null, { status: 404 });
}

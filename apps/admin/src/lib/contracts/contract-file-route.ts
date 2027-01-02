import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import {
  readContractFileForStaff,
  toContractFileResponse,
} from "@zoonk/core/contracts/contract-file";

/** A signed contract or an invoice, for our team only: `of` is the contract's or the payment's id. */
export async function getContractFile(request: Request): Promise<Response> {
  await requireAdminRouteAccess();
  const id = new URL(request.url).searchParams.get("of") ?? "";
  const file = await readContractFileForStaff(id);
  return file ? toContractFileResponse(file) : new Response(null, { status: 404 });
}

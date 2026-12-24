import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { listClaimDisputes } from "@zoonk/core/brands/pages/claim-disputes";
import { listUndoableDisputes } from "@zoonk/core/brands/pages/handovers";
import { listBrandPages } from "@zoonk/core/brands/pages/manage";
import { related } from "@zoonk/db";

async function cachedListCompanies(limit: number, offset: number, search?: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await listBrandPages({ limit, offset, search });

  return result.status === "ready"
    ? {
        pages: result.pages.map((page) => ({ ...page, organization: related(page.organization) })),
        total: result.total,
      }
    : { pages: [], total: 0 };
}

export function listCompanies(params: { limit: number; offset: number; search?: string }) {
  return cachedListCompanies(params.limit, params.offset, params.search);
}

export type ListedCompany = Awaited<ReturnType<typeof listCompanies>>["pages"][number];

export async function listPageDisputes() {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await listClaimDisputes();
  return result.status === "ready" ? result.disputes : [];
}

export async function listUndoablePageDisputes() {
  "use cache: private";
  await requireAdminRouteAccess();

  const result = await listUndoableDisputes();
  return result.status === "ready" ? result.disputes : [];
}

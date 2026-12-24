import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { listClaimDisputes } from "@zoonk/core/brands/pages/claim-disputes";
import { listUndoableDisputes } from "@zoonk/core/brands/pages/handovers";
import { listBrandPages } from "@zoonk/core/brands/pages/manage";
import { related } from "@zoonk/db";

const cachedListCompanies = cacheAdminData(
  async (limit: number, offset: number, search?: string) => {
    const result = await listBrandPages({ limit, offset, search });

    return result.status === "ready"
      ? {
          pages: result.pages.map((page) => ({
            ...page,
            organization: related(page.organization),
          })),
          total: result.total,
        }
      : { pages: [], total: 0 };
  },
);

export function listCompanies(params: { limit: number; offset: number; search?: string }) {
  return cachedListCompanies(params.limit, params.offset, params.search);
}

export type ListedCompany = Awaited<ReturnType<typeof listCompanies>>["pages"][number];

export const listPageDisputes = cacheAdminData(async () => {
  const result = await listClaimDisputes();
  return result.status === "ready" ? result.disputes : [];
});

export const listUndoablePageDisputes = cacheAdminData(async () => {
  const result = await listUndoableDisputes();
  return result.status === "ready" ? result.disputes : [];
});

import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { listClaimDisputes } from "@zoonk/core/brands/pages/claim-disputes";
import { listBrandPages } from "@zoonk/core/brands/pages/manage";

const cachedListCompanies = cacheAdminData(
  async (limit: number, offset: number, search?: string) => {
    const result = await listBrandPages({ limit, offset, search });
    return result.status === "ready" ? result : { pages: [], total: 0 };
  },
);

export function listCompanies(params: { limit: number; offset: number; search?: string }) {
  return cachedListCompanies(params.limit, params.offset, params.search);
}

export const listPageDisputes = cacheAdminData(async () => {
  const result = await listClaimDisputes();
  return result.status === "ready" ? result.disputes : [];
});

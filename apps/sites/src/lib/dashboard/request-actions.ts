"use server";

import { requestBrandAction } from "@zoonk/core/brands/approvals/request-brand-action";

export async function requestExportAction() {
  return requestBrandAction({ action: { input: {}, kind: "exportPeople" } });
}

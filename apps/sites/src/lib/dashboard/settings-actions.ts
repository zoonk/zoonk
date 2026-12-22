"use server";

import { type BrandActionInput } from "@zoonk/core/brands/approvals/brand-actions";
import { requestBrandAction } from "@zoonk/core/brands/approvals/request-brand-action";
import { openBillingPortal } from "@zoonk/core/brands/billing/open-billing-portal";
import { endBrandConnection } from "@zoonk/core/brands/connections/end-connection";
import { checkBrandDomain } from "@zoonk/core/brands/domains/actions";
import { setBrandLanguages } from "@zoonk/core/brands/pages/manage";
import { cancelInvitation } from "@zoonk/core/brands/team/invitations";
import { refresh } from "next/cache";

/** The company comes from the page's own address, never from the browser. */
export async function setLanguagesAction(languages: string[]) {
  const { status } = await setBrandLanguages({ languages });
  return { status };
}

export async function disconnectToolAction(tool: { clientId: string; userId: string }) {
  return endBrandConnection(tool);
}

export async function checkDomainAction() {
  return checkBrandDomain();
}

export async function cancelInvitationAction(invitationId: string) {
  const { status } = await cancelInvitation({ invitationId });

  if (status === "canceled") {
    refresh();
  }

  return { status };
}

export async function openPortalAction() {
  return openBillingPortal();
}

/** Core checks the kind, the inputs and the person's role before anything opens for approval. */
export async function requestProtectedAction(action: BrandActionInput) {
  return requestBrandAction({ action });
}

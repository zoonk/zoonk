"use server";

import { type BrandActionInput } from "@zoonk/core/brands/approvals/brand-actions";
import { requestBrandAction } from "@zoonk/core/brands/approvals/request-brand-action";
import { endBrandConnection } from "@zoonk/core/brands/connections/end-connection";
import { checkBrandDomain } from "@zoonk/core/brands/domains/actions";
import { setBrandLanguage } from "@zoonk/core/brands/pages/manage";
import { requestAddressChange } from "@zoonk/core/brands/pages/request-address-change";
import { cancelInvitation } from "@zoonk/core/brands/team/invitations";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { refresh } from "next/cache";
import { z } from "zod";

const languageSchema = z.object({ language: z.enum(SUPPORTED_LOCALES), on: z.boolean() });
const toolSchema = z.object({ clientId: z.string().min(1), userId: uuidSchema() });

/** The company comes from the page's own address, never from the browser. */
export async function setLanguageAction(change: Unchecked<{ language: string; on: boolean }>) {
  const parsed = languageSchema.safeParse(change);

  if (!parsed.success) {
    return { status: "invalid" as const };
  }

  const { status } = await setBrandLanguage(parsed.data);

  if (status === "saved") {
    refresh();
  }

  return { status };
}

export async function disconnectToolAction(tool: Unchecked<{ clientId: string; userId: string }>) {
  const parsed = toolSchema.safeParse(tool);
  return parsed.success ? endBrandConnection(parsed.data) : { status: "notFound" as const };
}

export async function checkDomainAction() {
  return checkBrandDomain();
}

export async function cancelInvitationAction(invitationId: Unchecked<string>) {
  if (!isUuid(invitationId)) {
    return { status: "notFound" as const };
  }

  const { status } = await cancelInvitation({ invitationId });

  if (status === "canceled") {
    refresh();
  }

  return { status };
}

/** Core checks the kind, the inputs and the person's role before anything opens for approval. */
export async function requestProtectedAction(action: Unchecked<BrandActionInput>) {
  return requestBrandAction({ action });
}

/** Apart from the others, since a name may need judging before anything opens for approval. */
export async function changeAddressAction(slug: Unchecked<string>) {
  return requestAddressChange(slug);
}

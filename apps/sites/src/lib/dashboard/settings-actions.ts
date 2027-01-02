"use server";

import { type BrandActionInput } from "@zoonk/core/brands/approvals/brand-actions";
import { runBrandAction } from "@zoonk/core/brands/approvals/run-brand-action";
import { endBrandConnection } from "@zoonk/core/brands/connections/end-connection";
import { checkBrandDomain } from "@zoonk/core/brands/domains/actions";
import { setBrandLanguage } from "@zoonk/core/brands/pages/manage";
import { cancelInvitation } from "@zoonk/core/brands/team/invitations";
import { showChange } from "@zoonk/core/cache/show-change";
import { leaveFromAction } from "@zoonk/learner-web/lib/leave-from-action";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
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
    showChange();
  }

  return { status };
}

export async function disconnectToolAction(tool: Unchecked<{ clientId: string; userId: string }>) {
  const parsed = toolSchema.safeParse(tool);
  return parsed.success ? endBrandConnection(parsed.data) : { status: "notFound" as const };
}

export async function checkDomainAction() {
  const { status } = await checkBrandDomain();
  showChange();
  return { status };
}

export async function cancelInvitationAction(invitationId: Unchecked<string>) {
  if (!isUuid(invitationId)) {
    return { status: "notFound" as const };
  }

  const { status } = await cancelInvitation({ invitationId });

  if (status === "canceled") {
    showChange();
  }

  return { status };
}

/** What a person presses in the dashboard. Core checks the kind, the inputs and their role. */
export async function brandAction(action: Unchecked<BrandActionInput>) {
  const answer = await runBrandAction({ action });

  if (answer.status === "approvalNeeded") {
    leaveFromAction(answer.url);
  }

  if (answer.status === "done" && answer.returnTo) {
    leaveFromAction(answer.returnTo);
  }

  // A refusal means the page shows something older than what's there.
  if (answer.status === "done" || answer.status === "refused") {
    showChange();
  }

  return answer;
}

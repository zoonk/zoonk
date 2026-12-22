"use server";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { claimCourseCertificate } from "@zoonk/core/certificates/claim-course-certificate";
import { markCertificateShown } from "@zoonk/core/certificates/mark-certificate-shown";
import { updateCurrentUser } from "@zoonk/core/users/current-user";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { z } from "zod";
import { logRefusedInput } from "../../lib/refused-input";

export async function markCertificateShownAction(code: string): Promise<void> {
  await markCertificateShown(code);
}

/** Writes the goal's finished level and plan certificates and returns all it holds; null when none. */
export async function claimCourseCertificateAction(
  goalId: string,
): Promise<OwnedCertificateFacts[] | null> {
  const result = await claimCourseCertificate(goalId);
  return result.status === "ready" ? result.certificates : null;
}

/** The profile name is the one every certificate shows, so this renames them all. */
export async function saveCertificateNameAction(name: string): Promise<boolean> {
  const input = z.string().safeParse(name);

  if (!input.success) {
    await logRefusedInput("saveCertificateNameAction", input.error);
    return false;
  }

  const trimmed = input.data.trim();

  if (!trimmed) {
    return false;
  }

  const { data, error } = await safeAsync(() => updateCurrentUser({ input: { name: trimmed } }));

  if (error) {
    reportFailure("Failed to save the name on certificates", {
      error,
      key: "saveCertificateNameAction",
    });
  }

  return Boolean(data);
}

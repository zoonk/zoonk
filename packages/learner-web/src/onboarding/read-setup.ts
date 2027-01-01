import "server-only";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { getRequestLocale } from "../i18n/locale";

/** A goal's setup for a Server Action, and the same one as `asking` when it must ask a question first. */
export async function readSetup({ goalId, tailor }: { goalId: string; tailor: boolean }) {
  const result = await getPathOnboarding({ goalId, locale: await getRequestLocale(), tailor });

  if (result.status !== "ready") {
    return null;
  }

  const { onboarding } = result;
  return { asking: onboarding.required.length > 0 ? onboarding : null, onboarding };
}

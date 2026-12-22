"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type AppHref, getLoginPath } from "../../lib/auth/login-href";

/**
 * Sign-up links are plain anchors (`/login` redirects to the auth app), so their href carries the
 * locale. Without `next`, the learner comes back to the page they left.
 */
export function useSignUpHref(next?: AppHref): string {
  return getLoginPath({ locale: useAppLocale(), next });
}

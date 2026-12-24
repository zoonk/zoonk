import { getActiveSubscription } from "@zoonk/core/auth/subscription";
import { getCoveringCompany } from "@zoonk/core/plus/get-covering-company";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { type SettingsPagesShown } from "./settings-links";

export async function getSettingsPagesShown(): Promise<SettingsPagesShown> {
  const [session, subscription, coveredBy] = await Promise.all([
    getLearnerSession(),
    getActiveSubscription(),
    getCoveringCompany(),
  ]);

  const hasAccount = Boolean(session && !session.user.isAnonymous);

  return {
    plus: hasAccount && Boolean(subscription ?? coveredBy),
    showLogout: hasAccount,
    showProfile: hasAccount,
  };
}

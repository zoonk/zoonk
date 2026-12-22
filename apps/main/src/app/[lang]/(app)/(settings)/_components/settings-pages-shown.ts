import { getActiveSubscription } from "@zoonk/core/auth/subscription";
import { getSession } from "@zoonk/core/users/get-session";
import { type SettingsPagesShown } from "./settings-links";

export async function getSettingsPagesShown(): Promise<SettingsPagesShown> {
  const [session, subscription] = await Promise.all([getSession(), getActiveSubscription()]);

  const hasAccount = Boolean(session && !session.user.isAnonymous);

  return {
    plus: hasAccount && Boolean(subscription),
    showLogout: hasAccount,
    showProfile: hasAccount,
  };
}

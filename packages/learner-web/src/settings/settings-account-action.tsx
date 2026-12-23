import { getLearnerSession } from "@zoonk/core/users/get-session";
import { SettingsAccountButton } from "./settings-account-button";

export async function SettingsAccountAction() {
  const session = await getLearnerSession();

  if (!session) {
    return <SettingsAccountButton status="visitor" />;
  }

  return session.user.isAnonymous ? <SettingsAccountButton status="guest" /> : null;
}

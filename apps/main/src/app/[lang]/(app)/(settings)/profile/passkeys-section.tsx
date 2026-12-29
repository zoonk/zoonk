import { getSession } from "@zoonk/core/users/get-session";
import { getPasskeys } from "@zoonk/core/users/passkeys";
import {
  PageSection,
  PageSectionFooter,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";
import { PasskeyList } from "./passkey-list";

const PASSKEYS_ID = "passkeys";

export async function PasskeysSection() {
  const [t, passkeys, session] = await Promise.all([getExtracted(), getPasskeys(), getSession()]);

  if (!passkeys || !session) {
    return null;
  }

  return (
    <PageSection aria-labelledby={PASSKEYS_ID}>
      <PageSectionHeader>
        <PageSectionTitle id={PASSKEYS_ID}>{t("Passkeys")}</PageSectionTitle>
      </PageSectionHeader>

      <PasskeyList
        footer={
          <PageSectionFooter>
            {t("Log in with your face, fingerprint or screen lock.")}
          </PageSectionFooter>
        }
        passkeys={passkeys}
        person={session.user}
      />
    </PageSection>
  );
}

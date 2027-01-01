import { DoorPage } from "@/components/join/door-page";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { CurrentPageLoginAnchor } from "@zoonk/learner-web/components/current-page-login-link";
import { getExtracted } from "next-intl/server";

export async function SignInGate({
  company,
  how,
  title,
}: {
  company?: React.ComponentProps<typeof DoorPage>["company"];
  /** In place of the ways to log in, where only one email will do. */
  how?: string;
  title?: string;
}) {
  const t = await getExtracted();

  return (
    <DoorPage
      company={company}
      line={how ?? t("With Google, Apple or a code we send to your email.")}
      picture={company ? null : getSticker("key")}
      title={title ?? t("Log in to continue")}
    >
      <EnterLink href="/login" link={CurrentPageLoginAnchor} size="lg">
        {t("Continue")}
      </EnterLink>
    </DoorPage>
  );
}

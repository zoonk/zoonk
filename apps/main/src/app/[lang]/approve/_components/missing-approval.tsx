import { AccountActions, AccountContent, AccountFrame } from "@/components/account/account-frame";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { NotFoundPage } from "@zoonk/learner-web/components/errors/not-found-page";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { getExtracted } from "next-intl/server";

/** The same answer for a link that expired, another company's and one that never was. */
export async function MissingApproval({
  person,
}: {
  person: { image?: string | null; name: string } | null;
}) {
  const t = await getExtracted();

  return (
    <NotFoundPage>
      <AccountFrame person={person}>
        <AccountContent>
          <h1 className="text-title text-balance">
            {t("There’s nothing here for you to approve")}
          </h1>
          <p>{t("The link may have expired, or be for another account.")}</p>
        </AccountContent>
        <AccountActions>
          <EnterLink href="/" link={Link}>
            {t("Go to the home page")}
          </EnterLink>
        </AccountActions>
      </AccountFrame>
    </NotFoundPage>
  );
}

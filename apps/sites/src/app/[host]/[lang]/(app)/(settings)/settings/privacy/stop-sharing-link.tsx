import { getCompanySite } from "@/lib/site";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import {
  ListGroup,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getMainPageUrl } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";

/** Someone takes back what this company sees on zoonk.com, where they agreed to it. */
export async function StopSharingLink() {
  const [t, locale, site, learner] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getCompanySite(),
    getLearnerSession(),
  ]);

  if (!site.subscribed || !learner || learner.user.isAnonymous) {
    return null;
  }

  return (
    <ListGroup>
      <ListRowLink href={getMainPageUrl({ locale, path: "/settings/privacy" })}>
        <ListRowContent>
          <ListRowTitle>{t("Stop sharing with {brand}", { brand: site.name })}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}

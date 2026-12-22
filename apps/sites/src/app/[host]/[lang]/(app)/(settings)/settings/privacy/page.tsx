import { PrivacyPage } from "@zoonk/learner-web/settings/privacy-page";
import { StopSharingLink } from "./stop-sharing-link";

export { getPrivacyMetadata as generateMetadata } from "@zoonk/learner-web/settings/privacy-page";

export default function Page() {
  return <PrivacyPage accountData={<StopSharingLink />} />;
}

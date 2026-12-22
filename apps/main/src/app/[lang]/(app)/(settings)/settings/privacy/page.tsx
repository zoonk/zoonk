import { PrivacyPage } from "@zoonk/learner-web/settings/privacy-page";
import { AccountData } from "./account-data";

export { getPrivacyMetadata as generateMetadata } from "@zoonk/learner-web/settings/privacy-page";

export default function Page() {
  return <PrivacyPage accountData={<AccountData />} />;
}

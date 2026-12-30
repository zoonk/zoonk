import { PrivacyPage } from "@zoonk/learner-web/settings/privacy-page";
import { AccountData } from "./account-data";
import { BlockedPeople } from "./blocked-people";
import { SharedCompanies } from "./shared-companies";

export { getPrivacyMetadata as generateMetadata } from "@zoonk/learner-web/settings/privacy-page";

export default function Page() {
  return (
    <PrivacyPage
      accountData={
        <>
          <SharedCompanies />
          <BlockedPeople />
          <AccountData />
        </>
      }
    />
  );
}

import { SettingsPage } from "@zoonk/learner-web/settings/settings-page";
import ProfilePage from "../profile/page";

export { getSettingsMetadata as generateMetadata } from "@zoonk/learner-web/settings/settings-page";

export default function Page() {
  return <SettingsPage profile={<ProfilePage />} />;
}

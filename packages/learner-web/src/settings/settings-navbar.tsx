import { SettingsNavLinks } from "./settings-links";
import { getSettingsPagesShown } from "./settings-pages-shown";

export async function SettingsNavbar() {
  return <SettingsNavLinks {...await getSettingsPagesShown()} />;
}

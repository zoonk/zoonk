import { SettingsLayout } from "@zoonk/learner-web/settings/settings-layout";
import { FollowUs } from "./_components/follow-us";

export default function Layout({ children }: LayoutProps<"/[lang]">) {
  return <SettingsLayout helpAside={<FollowUs />}>{children}</SettingsLayout>;
}

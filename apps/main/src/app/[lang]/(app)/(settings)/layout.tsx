import { SettingsLayout } from "@zoonk/learner-web/settings/settings-layout";
import { FollowUs } from "./_components/follow-us";
import { GetTheApp } from "./_components/get-the-app";

export default function Layout({ children }: LayoutProps<"/[lang]">) {
  return (
    <SettingsLayout accountAside={<GetTheApp />} helpAside={<FollowUs />}>
      {children}
    </SettingsLayout>
  );
}
